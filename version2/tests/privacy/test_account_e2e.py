"""M8 E2E tests: auth, encrypted workspaces, RLS isolation, consent, export, hard delete, peers."""
from __future__ import annotations

import os
import sys
import uuid
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2.api.config import Settings  # noqa: E402
from version2.api.db import create_db_engine  # noqa: E402
from version2.api.main import create_app  # noqa: E402
from version2.api.privacy import LocalAESGCMKeyWrapper  # noqa: E402

DEFAULT_TEST_DB_URL = "postgresql+psycopg://v2_admin:dev_only_change_me@127.0.0.1:5433/aistrategy_v2"


def _settings(db_url: str) -> Settings:
    return Settings(
        database_url=db_url,
        cmie_display_mode="derived_only",
        oidc_mode="local",
        oidc_issuer="https://local.test",
        oidc_audience="v2-api",
        oidc_local_secret="test-secret-key-at-least-32-bytes-long",
        kms_mode="local",
        kms_local_master_key_b64="",
        ephemeral_ttl_seconds=3600,
        rate_limit_per_minute=200,
        allow_pool_contributions=False,
    )


def test_peers_preview_and_unauth_guards() -> None:
    app = create_app(settings=_settings(DEFAULT_TEST_DB_URL), key_wrapper=LocalAESGCMKeyWrapper())
    c = TestClient(app)

    p = c.get("/v1/peers/preview")
    assert p.status_code == 200
    body = p.json()
    assert body["l2_enabled"] is False
    assert body["l3_enabled"] is False
    assert body["l3_k_min"] == 10
    assert len(body["groups"]) == 6

    assert c.get("/v1/workspaces").status_code == 401
    assert c.get("/v1/account/inventory").status_code == 401
    bad = c.get("/v1/workspaces", headers={"Authorization": "Bearer not-a-real-jwt"})
    assert bad.status_code == 401 and bad.json()["code"] == "INVALID_TOKEN"


def test_e2e_login_save_reload_isolate_export_delete() -> None:
    db_url = os.getenv("DATABASE_URL", DEFAULT_TEST_DB_URL)
    engine = create_db_engine(db_url)
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        engine.dispose()
        pytest.skip(f"PostgreSQL 16 not reachable at {db_url}: {exc}")
    engine.dispose()

    app = create_app(settings=_settings(db_url), key_wrapper=LocalAESGCMKeyWrapper())
    c = TestClient(app)

    alice_alias = f"alice_{uuid.uuid4().hex[:6]}"
    bob_alias = f"bob_{uuid.uuid4().hex[:6]}"
    alice_tok = c.post("/v1/auth/dev-token", json={"email_alias": alice_alias}).json()["access_token"]
    bob_tok = c.post("/v1/auth/dev-token", json={"email_alias": bob_alias}).json()["access_token"]
    ha = {"Authorization": f"Bearer {alice_tok}"}
    hb = {"Authorization": f"Bearer {bob_tok}"}

    try:
        # Alice creates DemoPharma session and saves encrypted workspace
        sid = c.post("/v1/sessions/demo").json()["session_id"]
        save_r = c.post(
            "/v1/workspaces",
            headers=ha,
            json={"session_id": sid, "label": "Alice Saved Pharma"},
        )
        assert save_r.status_code == 201
        wid = save_r.json()["workspace_id"]

        # Alice sees it; Bob cannot list, load, or delete it
        alice_list = c.get("/v1/workspaces", headers=ha).json()["workspaces"]
        assert [w["workspace_id"] for w in alice_list] == [wid]
        assert c.get("/v1/workspaces", headers=hb).json()["workspaces"] == []
        assert c.post(f"/v1/workspaces/{wid}/load", headers=hb).status_code == 404
        assert c.delete(f"/v1/workspaces/{wid}", headers=hb).status_code == 404

        # Alice reloads into a fresh Ephemeral session
        loaded = c.post(f"/v1/workspaces/{wid}/load", headers=ha)
        assert loaded.status_code == 200
        assert loaded.json()["company_name"] == "DemoPharma (synthetic)"
        assert 2025 in loaded.json()["available_fys"]

        # Inventory & default-off consent log
        inv = c.get("/v1/account/inventory", headers=ha).json()
        assert inv["saved_workspace_count"] == 1
        assert inv["pool_opt_in"] is False
        con = c.post("/v1/account/consent", headers=ha, json={"scope": "pool_contribution", "granted": False})
        assert con.status_code == 200 and con.json()["granted"] is False

        # Export JSON contains Alice's decrypted workspace
        exp = c.get("/v1/account/export", headers=ha)
        assert exp.status_code == 200
        assert exp.json()["workspaces"][0]["label"] == "Alice Saved Pharma"

        # Hard delete wipes rows + destroys DEK and returns non-PII SHA-256 receipt
        del_r = c.delete("/v1/account", headers=ha)
        assert del_r.status_code == 200
        receipt = del_r.json()
        assert receipt["deleted_workspaces"] == 1
        assert receipt["deleted_consents"] == 1
        assert receipt["dek_destroyed"] is True
        assert alice_alias not in receipt["tenant_hash"]
        assert len(receipt["receipt_hash"]) == 64

        assert c.get("/v1/workspaces", headers=ha).json()["workspaces"] == []
        assert c.get("/v1/account/inventory", headers=ha).json()["saved_workspace_count"] == 0
    finally:
        c.delete("/v1/account", headers=ha)
        c.delete("/v1/account", headers=hb)
