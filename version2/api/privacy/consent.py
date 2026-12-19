"""Default-off consent enforcement helpers."""
from __future__ import annotations


class ConsentPolicyError(PermissionError):
    """Raised when an operation requiring explicit opt-in consent lacks it."""


def require_pool_opt_in(pool_opt_in: bool, feature_enabled: bool = False) -> None:
    """Enforce default-off policy for shared pool contributions (L3)."""
    if not feature_enabled:
        raise ConsentPolicyError("Community pool contributions (L3) are disabled.")
    if not pool_opt_in:
        raise ConsentPolicyError("Explicit opt-in consent is required before contributing to pool.")
