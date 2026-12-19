"""OIDC/JWT verifier Protocol + local HS256 dev/CI adapter (ADR 0001)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Protocol

import jwt


class AuthError(PermissionError):
    """Raised when a bearer token is missing, invalid, expired, or lacks tenant_id."""


@dataclass(frozen=True)
class AuthPrincipal:
    """Verified authenticated caller bound to a single tenant_id."""

    subject: str
    tenant_id: str
    issuer: str


class OIDCVerifier(Protocol):
    """Thin JWT verification interface (swap local mock <-> Auth0/Clerk/Supabase JWKS)."""

    def verify(self, token: str) -> AuthPrincipal: ...


class LocalJWTVerifier:
    """HS256 local JWT issuer/verifier for dev and CI (zero external IdP needed)."""

    def __init__(self, secret: str, issuer: str, audience: str) -> None:
        if len(secret) < 16:
            raise ValueError("JWT secret must be at least 16 characters")
        self._secret = secret
        self._issuer = issuer
        self._audience = audience

    def issue_token(
        self,
        subject: str,
        tenant_id: str,
        expires_in_seconds: int = 3600,
        now: datetime | None = None,
    ) -> str:
        """Mint a signed HS256 JWT (for local dev/tests only)."""
        base = (now or datetime.now(UTC)).astimezone(UTC)
        payload = {
            "sub": subject,
            "tenant_id": tenant_id,
            "iss": self._issuer,
            "aud": self._audience,
            "iat": int(base.timestamp()),
            "exp": int((base + timedelta(seconds=expires_in_seconds)).timestamp()),
        }
        return str(jwt.encode(payload, self._secret, algorithm="HS256"))

    def verify(self, token: str) -> AuthPrincipal:
        """Validate signature, issuer, audience, expiry, and required claims."""
        if not token:
            raise AuthError("Missing bearer token")
        try:
            claims = jwt.decode(
                token,
                self._secret,
                algorithms=["HS256"],
                issuer=self._issuer,
                audience=self._audience,
                options={"require": ["sub", "tenant_id", "exp", "iss", "aud"]},
            )
        except jwt.PyJWTError as exc:
            raise AuthError(f"Invalid bearer token: {type(exc).__name__}") from exc

        sub = str(claims.get("sub", "")).strip()
        tid = str(claims.get("tenant_id", "")).strip()
        if not sub or not tid:
            raise AuthError("Token missing non-empty sub or tenant_id claim")
        return AuthPrincipal(subject=sub, tenant_id=tid, issuer=str(claims["iss"]))


def create_oidc_verifier(
    oidc_mode: str = "local",
    secret: str = "dev-only-jwt-secret-change-in-prod-32b",
    issuer: str = "https://local.aistrategy.test",
    audience: str = "ai-strategy-v2-api",
) -> OIDCVerifier:
    """Factory returning the configured OIDC verifier."""
    if oidc_mode == "local":
        return LocalJWTVerifier(secret=secret, issuer=issuer, audience=audience)
    raise NotImplementedError(
        f"OIDC_MODE='{oidc_mode}' requires the production JWKS adapter (deferred to deployment)."
    )
