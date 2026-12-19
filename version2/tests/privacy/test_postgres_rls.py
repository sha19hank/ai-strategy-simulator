"""Live PostgreSQL 16 + RLS + cryptographic erasure privacy acceptance tests.

Runs against DATABASE_URL (defaults to local Docker Postgres on 127.0.0.1:5433)
and in GitHub Actions CI via the postgres:16-alpine service container.
"""
from __future__ import annotations

import os
import sys
import uuid
from pathlib import Path

import pytest
from cryptography.exceptions import InvalidTag
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, ProgrammingError

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2.api.db import create_db_engine, create_session_factory, run_migrations  # noqa: E402
from version2.api.privacy import (  # noqa: E402
    ConsentPolicyError,
    LocalAESGCMKeyWrapper,
)
from version2.api.privacy.kms import EncryptedPayload, decrypt_with_dek  # noqa: E402
from version2.api.repos import BenchmarkRepo, WorkspaceRepo  # noqa: E402

DEFAULT_TEST_DB_URL = "postgresql+psycopg://v2_admin:dev_only_change_me@127.0.0.1:5433/aistrategy_v2"
DERIVED_DIR = Path(__file__).resolve().parents[2] / "data" / "derived"


@pytest.fixture(scope="module")
def pg_url() -> str:
    url = os.getenv("DATABASE_URL", DEFAULT_TEST_DB_URL)
    engine = create_db_engine(url)
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        engine.dispose()
        pytest.skip(f"PostgreSQL 16 not reachable at {url}: {exc}")
    engine.dispose()
    run_migrations(url)
    # Verify migrations are idempotent
    run_migrations(url)
    return url


def _unique_tenant(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def test_two_tenant_rls_isolation_and_fail_closed(pg_url: str) -> None:
    engine = create_db_engine(pg_url)
    sf = create_session_factory(engine)
    kms = LocalAESGCMKeyWrapper()
    t_a, t_b = _unique_tenant("alice"), _unique_tenant("bob")
    repo_a = WorkspaceRepo(sf, kms, t_a)
    repo_b = WorkspaceRepo(sf, kms, t_b)

    try:
        ws_a = repo_a.save_workspace("Alice Pharma", {"sales": 12600.0, "fy": 2025})
        assert repo_a.list_workspace_ids() == [ws_a]
        got_a = repo_a.get_workspace(ws_a)
        assert got_a is not None and got_a.label == "Alice Pharma"

        # Tenant B sees ZERO of Tenant A's rows (enforced by PostgreSQL FORCE RLS)
        assert repo_b.list_workspace_ids() == []
        assert repo_b.get_workspace(ws_a) is None

        # Fail-closed check: v2_tenant_role with UNSET app.tenant_id sees 0 rows
        with engine.begin() as conn:
            conn.execute(text("SET LOCAL ROLE v2_tenant_role"))
            conn.execute(text("SELECT set_config('app.tenant_id', '', true)"))
            count = conn.execute(text("SELECT count(*) FROM tenant.workspaces")).scalar_one()
            assert count == 0
            # Delete with wrong tenant touches 0 rows
            del_res = conn.execute(
                text("DELETE FROM tenant.workspaces WHERE workspace_id = :wid"),
                {"wid": ws_a},
            )
            assert del_res.rowcount == 0
    finally:
        repo_a.hard_delete()
        repo_b.hard_delete()
        engine.dispose()


def test_benchmark_role_cannot_access_tenant_or_pool_schemas(pg_url: str) -> None:
    engine = create_db_engine(pg_url)
    try:
        with engine.begin() as conn:
            conn.execute(text("SET LOCAL ROLE v2_benchmark_role"))
            # Allowed: public benchmark metadata
            conn.execute(text("SELECT count(*) FROM benchmark.snapshot_meta"))

        with engine.begin() as conn:
            conn.execute(text("SET LOCAL ROLE v2_benchmark_role"))
            with pytest.raises(ProgrammingError):
                conn.execute(text("SELECT * FROM tenant.workspaces"))

        with engine.begin() as conn:
            conn.execute(text("SET LOCAL ROLE v2_benchmark_role"))
            with pytest.raises(ProgrammingError):
                conn.execute(text("SELECT * FROM pool.contributions"))
    finally:
        engine.dispose()


def test_consent_append_only_default_off_and_hard_delete_crypto_erasure(pg_url: str) -> None:
    engine = create_db_engine(pg_url)
    sf = create_session_factory(engine)
    kms = LocalAESGCMKeyWrapper()
    t_a = _unique_tenant("erase")
    repo_a = WorkspaceRepo(sf, kms, t_a, pool_feature_enabled=True)

    ws_id = repo_a.save_workspace("Private Co", {"pat": 999.0})
    cid = repo_a.record_consent("pool_contribution", granted=False, policy_version="v1")

    # Default-off consent blocks pool contribution
    with pytest.raises(ConsentPolicyError):
        repo_a.contribute_to_pool("pharma_in", 2025, "api", {"roe": "Green"}, "hash_x")

    # Append-only trigger blocks UPDATE on consent_log
    with pytest.raises(DBAPIError, match="append-only"), engine.begin() as conn:
        conn.execute(
            text("UPDATE tenant.consent_log SET granted = TRUE WHERE consent_id = :cid"),
            {"cid": cid},
        )

    # Capture raw ciphertext + nonce before erasure to prove DEK destruction works
    with engine.begin() as conn:
        raw = conn.execute(
            text(
                "SELECT payload_ciphertext, payload_nonce, aad_version "
                "FROM tenant.workspaces WHERE workspace_id = :wid"
            ),
            {"wid": ws_id},
        ).fetchone()
    assert raw is not None
    old_payload = EncryptedPayload(bytes(raw[0]), bytes(raw[1]), int(raw[2]))

    receipt = repo_a.hard_delete()
    assert receipt.deleted_workspaces == 1
    assert receipt.deleted_consents == 1
    assert receipt.dek_destroyed is True
    assert t_a not in receipt.tenant_hash

    # Zero rows remain for Tenant A across private tables
    with engine.begin() as conn:
        assert (
            conn.execute(
                text("SELECT count(*) FROM tenant.workspaces WHERE tenant_id = :t"), {"t": t_a}
            ).scalar_one()
            == 0
        )
        assert (
            conn.execute(
                text("SELECT count(*) FROM tenant.tenant_keys WHERE tenant_id = :t"), {"t": t_a}
            ).scalar_one()
            == 0
        )
        assert (
            conn.execute(
                text("SELECT count(*) FROM tenant.consent_log WHERE tenant_id = :t"), {"t": t_a}
            ).scalar_one()
            == 0
        )
        assert (
            conn.execute(
                text("SELECT count(*) FROM tenant.tenants WHERE tenant_id = :t"), {"t": t_a}
            ).scalar_one()
            == 0
        )
        # Non-PII receipt exists
        assert (
            conn.execute(
                text("SELECT count(*) FROM tenant.deletion_receipts WHERE receipt_id = :rid"),
                {"rid": receipt.receipt_id},
            ).scalar_one()
            == 1
        )

    # Old ciphertext cannot be decrypted with a new DEK
    new_dek, _ = kms.generate_and_wrap_dek(t_a)
    with pytest.raises(InvalidTag):
        decrypt_with_dek(old_payload, new_dek, t_a)
    engine.dispose()


def test_benchmark_outputs_invariant_to_private_tenant_rows(pg_url: str) -> None:
    if not (DERIVED_DIR / "pharma_in" / "latest.json").is_file():
        pytest.skip("Local Parquet snapshot not present in this environment")

    brepo = BenchmarkRepo(derived_dir=DERIVED_DIR, pack_id="pharma_in")
    before = brepo.get_industry_inputs()

    engine = create_db_engine(pg_url)
    sf = create_session_factory(engine)
    kms = LocalAESGCMKeyWrapper()
    tid = _unique_tenant("iso")
    wrepo = WorkspaceRepo(sf, kms, tid)
    try:
        wrepo.save_workspace("Huge Fake Co", {"sales": 999999999.0})
        after = brepo.get_industry_inputs()
        assert before.equals(after)
    finally:
        wrepo.hard_delete()
        engine.dispose()
