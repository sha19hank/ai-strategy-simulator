"""Privacy controls: envelope encryption, allow-list logger, consent, and erasure receipts."""
from __future__ import annotations

from .consent import ConsentPolicyError, require_pool_opt_in
from .erasure import DeletionReceipt, build_deletion_receipt, hash_tenant_id
from .kms import (
    EncryptedPayload,
    KeyWrapper,
    LocalAESGCMKeyWrapper,
    create_key_wrapper,
)
from .logger import ALLOWED_LOG_KEYS, SafeLogger

__all__ = [
    "ALLOWED_LOG_KEYS",
    "ConsentPolicyError",
    "DeletionReceipt",
    "EncryptedPayload",
    "KeyWrapper",
    "LocalAESGCMKeyWrapper",
    "SafeLogger",
    "build_deletion_receipt",
    "create_key_wrapper",
    "hash_tenant_id",
    "require_pool_opt_in",
]
