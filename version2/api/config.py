"""Environment-driven settings for Version 2 API & SaaS core."""
from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Literal

DisplayMode = Literal["derived_only", "full"]


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings loaded from environment variables."""

    database_url: str
    cmie_display_mode: DisplayMode
    oidc_mode: str
    oidc_issuer: str
    oidc_audience: str
    oidc_local_secret: str
    kms_mode: str
    kms_local_master_key_b64: str
    ephemeral_ttl_seconds: int
    rate_limit_per_minute: int
    allow_pool_contributions: bool
    max_upload_bytes: int = 5 * 1024 * 1024
    max_upload_rows: int = 200
    max_upload_cols: int = 100

    @classmethod
    def from_env(cls) -> Settings:
        """Build Settings from process env with safe local-dev defaults."""
        raw_mode = os.getenv("CMIE_DISPLAY_MODE", "derived_only").strip().lower()
        mode: DisplayMode = "full" if raw_mode == "full" else "derived_only"
        return cls(
            database_url=os.getenv(
                "DATABASE_URL",
                "postgresql+psycopg://v2_admin:dev_only_change_me@127.0.0.1:5433/aistrategy_v2",
            ),
            cmie_display_mode=mode,
            oidc_mode=os.getenv("OIDC_MODE", "local"),
            oidc_issuer=os.getenv("OIDC_ISSUER", "https://local.aistrategy.test"),
            oidc_audience=os.getenv("OIDC_AUDIENCE", "ai-strategy-v2-api"),
            oidc_local_secret=os.getenv("OIDC_LOCAL_SECRET", "dev-only-jwt-secret-change-in-prod-32b"),
            kms_mode=os.getenv("KMS_MODE", "local"),
            kms_local_master_key_b64=os.getenv("KMS_LOCAL_MASTER_KEY_B64", ""),
            ephemeral_ttl_seconds=int(os.getenv("EPHEMERAL_TTL_SECONDS", "3600")),
            rate_limit_per_minute=int(os.getenv("RATE_LIMIT_PER_MINUTE", "60")),
            allow_pool_contributions=os.getenv("ALLOW_POOL_CONTRIBUTIONS", "false").lower() == "true",
            max_upload_bytes=int(os.getenv("MAX_UPLOAD_BYTES", str(5 * 1024 * 1024))),
            max_upload_rows=int(os.getenv("MAX_UPLOAD_ROWS", "200")),
            max_upload_cols=int(os.getenv("MAX_UPLOAD_COLS", "100")),
        )
