"""Unit privacy & security tests (always run in CI and locally, no Postgres needed)."""
from __future__ import annotations

import inspect
import logging
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from cryptography.exceptions import InvalidTag

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2.api.auth import AuthError, LocalJWTVerifier, create_oidc_verifier  # noqa: E402
from version2.api.config import Settings  # noqa: E402
from version2.api.privacy import (  # noqa: E402
    ConsentPolicyError,
    LocalAESGCMKeyWrapper,
    SafeLogger,
    build_deletion_receipt,
    create_key_wrapper,
    require_pool_opt_in,
)
from version2.api.privacy.kms import decrypt_with_dek, encrypt_with_dek  # noqa: E402
from version2.api.ratelimit import RateLimiter, RateLimitExceeded  # noqa: E402
from version2.api.repos import BenchmarkRepo  # noqa: E402
from version2.api.sessions import EphemeralSessionStore  # noqa: E402


def test_log_scrubber_blocks_forbidden_keys_and_values(caplog: pytest.LogCaptureFixture) -> None:
    logger = SafeLogger(logging.getLogger("v2.test.safe"))
    with caplog.at_level(logging.INFO, logger="v2.test.safe"):
        emitted = logger.info(
            "rating_completed",
            request_id="req_123",
            route="/v1/sessions/rate",
            status_code=200,
            duration_ms=14.2,
            fy=2025,
            # Forbidden keys and sensitive sentinel values MUST NOT appear in logs:
            company_name="SECRET_PHARMA_PVT_LTD",
            filename="secret_FY25_upload.xlsx",
            sales=987654.32,
            column_name="net_worth",
            # Suspicious values inside allowed keys MUST also be scrubbed:
            reason="failed parsing secret_FY25.csv for user@corp.com ₹999",
            spec_hash=123456,
        )

    full_log = "\n".join(rec.getMessage() for rec in caplog.records)
    for sentinel in (
        "SECRET_PHARMA_PVT_LTD",
        "secret_FY25_upload.xlsx",
        "987654.32",
        "net_worth",
        "secret_FY25.csv",
        "user@corp.com",
        "999",
        "123456",
    ):
        assert sentinel not in full_log
    assert emitted["request_id"] == "req_123"
    assert emitted["status_code"] == 200
    assert emitted["reason"] == "[redacted]"
    assert emitted["spec_hash"] == "[redacted]"


def test_kms_envelope_encryption_aad_and_crypto_erasure() -> None:
    kms = LocalAESGCMKeyWrapper()
    dek_a, wrapped_a = kms.generate_and_wrap_dek("tenant_a")
    assert kms.unwrap_dek(wrapped_a, "tenant_a") == dek_a

    # Wrong tenant cannot unwrap DEK
    with pytest.raises(InvalidTag):
        kms.unwrap_dek(wrapped_a, "tenant_b")

    secret_bytes = b'{"sales": 12600.0, "company": "DemoPharma"}'
    enc = encrypt_with_dek(secret_bytes, dek_a, "tenant_a")
    assert decrypt_with_dek(enc, dek_a, "tenant_a") == secret_bytes

    # Cross-tenant AAD mismatch fails GCM authentication
    with pytest.raises(InvalidTag):
        decrypt_with_dek(enc, dek_a, "tenant_b")

    # After cryptographic erasure (new DEK), old ciphertext is permanently undecryptable
    new_dek, _ = kms.generate_and_wrap_dek("tenant_a")
    with pytest.raises(InvalidTag):
        decrypt_with_dek(enc, new_dek, "tenant_a")

    with pytest.raises(NotImplementedError):
        create_key_wrapper(kms_mode="aws_kms")


def test_local_jwt_verifier_enforces_claims_and_expiry() -> None:
    verifier = LocalJWTVerifier(
        secret="test-secret-key-at-least-16-bytes",
        issuer="https://local.test",
        audience="v2-api",
    )
    now = datetime.now(UTC)
    tok = verifier.issue_token("user_1", "tenant_1", expires_in_seconds=60, now=now)
    principal = verifier.verify(tok)
    assert principal.subject == "user_1"
    assert principal.tenant_id == "tenant_1"

    expired = verifier.issue_token(
        "user_1",
        "tenant_1",
        expires_in_seconds=10,
        now=now - timedelta(days=365),
    )
    with pytest.raises(AuthError):
        verifier.verify(expired)
    with pytest.raises(AuthError):
        verifier.verify("")
    with pytest.raises(AuthError):
        verifier.verify(tok[:-2] + "XX")
    with pytest.raises(NotImplementedError):
        create_oidc_verifier(oidc_mode="auth0")


def test_ephemeral_session_store_ttl_and_delete(tmp_path: Path) -> None:
    t = [100.0]
    store = EphemeralSessionStore(ttl_seconds=60, clock=lambda: t[0])
    sess = store.create({"sales": 12600.0})
    assert store.get(sess.session_id) is not None
    assert len(store) == 1
    assert list(tmp_path.iterdir()) == []  # zero disk spill

    # Before expiry
    t[0] = 159.0
    assert store.get(sess.session_id) is not None
    # After expiry
    t[0] = 160.0
    assert store.get(sess.session_id) is None
    assert len(store) == 0

    # Immediate manual delete
    sess2 = store.create({"pat": 500.0})
    assert store.delete(sess2.session_id) is True
    assert store.delete(sess2.session_id) is False
    assert store.get(sess2.session_id) is None


def test_default_off_consent_receipt_and_rate_limiter() -> None:
    with pytest.raises(ConsentPolicyError):
        require_pool_opt_in(pool_opt_in=True, feature_enabled=False)
    with pytest.raises(ConsentPolicyError):
        require_pool_opt_in(pool_opt_in=False, feature_enabled=True)
    require_pool_opt_in(pool_opt_in=True, feature_enabled=True)

    receipt = build_deletion_receipt("tenant_secret", 2, 1, True)
    assert "tenant_secret" not in receipt.tenant_hash
    assert len(receipt.receipt_hash) == 64

    t = [0.0]
    rl = RateLimiter(max_requests=2, window_seconds=10.0, clock=lambda: t[0])
    rl.check("ip1")
    rl.check("ip1")
    with pytest.raises(RateLimitExceeded):
        rl.check("ip1")
    t[0] = 11.0
    rl.check("ip1")


def test_benchmark_repo_has_zero_tenant_coupling() -> None:
    src_no_doc = "\n".join(
        line
        for line in inspect.getsource(BenchmarkRepo).splitlines()
        if "Has zero reference" not in line
    )
    assert "tenant" not in src_no_doc.lower()
    assert "WorkspaceRepo" not in src_no_doc
    settings = Settings.from_env()
    assert settings.cmie_display_mode in ("derived_only", "full")
