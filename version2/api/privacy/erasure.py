"""Cryptographic erasure receipts containing zero user data or raw identifiers."""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import UTC, datetime


@dataclass(frozen=True)
class DeletionReceipt:
    """Non-PII proof returned after hard-deleting a tenant's rows and DEK."""

    receipt_id: str
    tenant_hash: str
    receipt_hash: str
    deleted_workspaces: int
    deleted_consents: int
    dek_destroyed: bool
    erased_at_utc: str


def hash_tenant_id(tenant_id: str) -> str:
    """Return one-way SHA-256 hex digest of tenant_id (no raw ID stored in receipts)."""
    return hashlib.sha256(f"v2-tenant:{tenant_id}".encode()).hexdigest()


def build_deletion_receipt(
    tenant_id: str,
    deleted_workspaces: int,
    deleted_consents: int,
    dek_destroyed: bool,
    erased_at: datetime | None = None,
) -> DeletionReceipt:
    """Construct a deterministic SHA-256 deletion receipt."""
    ts = (erased_at or datetime.now(UTC)).astimezone(UTC).isoformat()
    t_hash = hash_tenant_id(tenant_id)
    body = {
        "tenant_hash": t_hash,
        "deleted_workspaces": int(deleted_workspaces),
        "deleted_consents": int(deleted_consents),
        "dek_destroyed": bool(dek_destroyed),
        "erased_at_utc": ts,
    }
    r_hash = hashlib.sha256(
        json.dumps(body, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    return DeletionReceipt(
        receipt_id=f"del_{r_hash[:16]}",
        tenant_hash=t_hash,
        receipt_hash=r_hash,
        deleted_workspaces=int(deleted_workspaces),
        deleted_consents=int(deleted_consents),
        dek_destroyed=bool(dek_destroyed),
        erased_at_utc=ts,
    )
