"""Tenant-scoped encrypted workspace repository enforcing PostgreSQL RLS + per-tenant DEKs."""
from __future__ import annotations

import json
import secrets
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any, cast

from sqlalchemy import text
from sqlalchemy.engine import CursorResult
from sqlalchemy.orm import Session, sessionmaker

from version2.api.privacy.consent import require_pool_opt_in
from version2.api.privacy.erasure import DeletionReceipt, build_deletion_receipt
from version2.api.privacy.kms import (
    EncryptedPayload,
    KeyWrapper,
    decrypt_with_dek,
    encrypt_with_dek,
)


@dataclass(frozen=True)
class WorkspaceRecord:
    """Decrypted workspace returned strictly to its owning tenant."""

    workspace_id: str
    tenant_id: str
    label: str
    payload: dict[str, Any]


class WorkspaceRepo:
    """Scoped repository bound to a single tenant_id.

    Every transaction executes under `v2_tenant_role` (NOBYPASSRLS) with
    transaction-local `app.tenant_id`, ensuring PostgreSQL enforces isolation.
    """

    def __init__(
        self,
        session_factory: sessionmaker[Session],
        key_wrapper: KeyWrapper,
        tenant_id: str,
        pool_feature_enabled: bool = False,
    ) -> None:
        tid = tenant_id.strip()
        if not tid:
            raise ValueError("WorkspaceRepo requires a non-empty tenant_id")
        self._session_factory = session_factory
        self._kms = key_wrapper
        self._tenant_id = tid
        self._pool_feature_enabled = pool_feature_enabled

    @property
    def tenant_id(self) -> str:
        return self._tenant_id

    @contextmanager
    def _tenant_tx(self) -> Iterator[Session]:
        session = self._session_factory()
        try:
            with session.begin():
                session.execute(text("SET LOCAL ROLE v2_tenant_role"))
                session.execute(
                    text("SELECT set_config('app.tenant_id', :tid, true)"),
                    {"tid": self._tenant_id},
                )
                yield session
        finally:
            session.close()

    def _ensure_tenant_and_dek(self, session: Session) -> bytes:
        session.execute(
            text(
                "INSERT INTO tenant.tenants (tenant_id) VALUES (:tid) "
                "ON CONFLICT (tenant_id) DO NOTHING"
            ),
            {"tid": self._tenant_id},
        )
        row = session.execute(
            text("SELECT wrapped_dek FROM tenant.tenant_keys WHERE tenant_id = :tid"),
            {"tid": self._tenant_id},
        ).fetchone()
        if row is not None:
            return self._kms.unwrap_dek(bytes(row[0]), self._tenant_id)
        dek, wrapped = self._kms.generate_and_wrap_dek(self._tenant_id)
        session.execute(
            text(
                "INSERT INTO tenant.tenant_keys (tenant_id, wrapped_dek, kms_key_id) "
                "VALUES (:tid, :wrapped, :kid)"
            ),
            {"tid": self._tenant_id, "wrapped": wrapped, "kid": self._kms.key_id},
        )
        return dek

    def save_workspace(
        self,
        label: str,
        payload: dict[str, Any],
        workspace_id: str | None = None,
    ) -> str:
        """Encrypt and persist a workspace for this tenant; returns workspace_id."""
        wid = workspace_id or f"ws_{secrets.token_hex(12)}"
        with self._tenant_tx() as session:
            dek = self._ensure_tenant_and_dek(session)
            enc_label = encrypt_with_dek(label.encode("utf-8"), dek, self._tenant_id)
            enc_payload = encrypt_with_dek(
                json.dumps(payload, sort_keys=True, allow_nan=False).encode("utf-8"),
                dek,
                self._tenant_id,
            )
            session.execute(
                text(
                    """
                    INSERT INTO tenant.workspaces (
                        workspace_id, tenant_id, label_ciphertext, label_nonce,
                        payload_ciphertext, payload_nonce, aad_version, updated_at
                    ) VALUES (
                        :wid, :tid, :lct, :lnonce, :pct, :pnonce, :aad, now()
                    )
                    ON CONFLICT (workspace_id) DO UPDATE SET
                        label_ciphertext = EXCLUDED.label_ciphertext,
                        label_nonce = EXCLUDED.label_nonce,
                        payload_ciphertext = EXCLUDED.payload_ciphertext,
                        payload_nonce = EXCLUDED.payload_nonce,
                        aad_version = EXCLUDED.aad_version,
                        updated_at = now()
                    """
                ),
                {
                    "wid": wid,
                    "tid": self._tenant_id,
                    "lct": enc_label.ciphertext,
                    "lnonce": enc_label.nonce,
                    "pct": enc_payload.ciphertext,
                    "pnonce": enc_payload.nonce,
                    "aad": enc_payload.aad_version,
                },
            )
        return wid

    def get_workspace(self, workspace_id: str) -> WorkspaceRecord | None:
        """Fetch and decrypt a workspace owned by this tenant (None if missing or other tenant)."""
        with self._tenant_tx() as session:
            row = session.execute(
                text(
                    """
                    SELECT w.workspace_id, w.tenant_id, w.label_ciphertext, w.label_nonce,
                           w.payload_ciphertext, w.payload_nonce, w.aad_version, k.wrapped_dek
                    FROM tenant.workspaces w
                    JOIN tenant.tenant_keys k ON k.tenant_id = w.tenant_id
                    WHERE w.workspace_id = :wid
                    """
                ),
                {"wid": workspace_id},
            ).fetchone()
            if row is None:
                return None
            dek = self._kms.unwrap_dek(bytes(row[7]), self._tenant_id)
            label_bytes = decrypt_with_dek(
                EncryptedPayload(bytes(row[2]), bytes(row[3]), int(row[6])), dek, self._tenant_id
            )
            payload_bytes = decrypt_with_dek(
                EncryptedPayload(bytes(row[4]), bytes(row[5]), int(row[6])), dek, self._tenant_id
            )
            return WorkspaceRecord(
                workspace_id=str(row[0]),
                tenant_id=str(row[1]),
                label=label_bytes.decode("utf-8"),
                payload=dict(json.loads(payload_bytes.decode("utf-8"))),
            )

    def list_workspace_ids(self) -> list[str]:
        """Return workspace IDs belonging solely to this tenant."""
        with self._tenant_tx() as session:
            rows = session.execute(
                text("SELECT workspace_id FROM tenant.workspaces ORDER BY created_at, workspace_id")
            ).fetchall()
            return [str(r[0]) for r in rows]

    def delete_workspace(self, workspace_id: str) -> bool:
        """Delete a single workspace owned by this tenant under RLS."""
        with self._tenant_tx() as session:
            res = cast(
                CursorResult[Any],
                session.execute(
                    text("DELETE FROM tenant.workspaces WHERE workspace_id = :wid"),
                    {"wid": workspace_id},
                ),
            )
            return int(res.rowcount or 0) > 0

    def record_consent(self, scope: str, granted: bool, policy_version: str = "v1") -> int:
        """Append a consent decision (default-off; append-only)."""
        with self._tenant_tx() as session:
            self._ensure_tenant_and_dek(session)
            row = session.execute(
                text(
                    """
                    INSERT INTO tenant.consent_log (tenant_id, scope, granted, policy_version)
                    VALUES (:tid, :scope, :granted, :pv)
                    RETURNING consent_id
                    """
                ),
                {"tid": self._tenant_id, "scope": scope, "granted": bool(granted), "pv": policy_version},
            ).fetchone()
            assert row is not None
            return int(row[0])

    def has_pool_opt_in(self) -> bool:
        """Return True only if the tenant's latest pool_contribution consent is explicitly True."""
        with self._tenant_tx() as session:
            row = session.execute(
                text(
                    """
                    SELECT granted FROM tenant.consent_log
                    WHERE scope = 'pool_contribution'
                    ORDER BY recorded_at DESC, consent_id DESC
                    LIMIT 1
                    """
                )
            ).fetchone()
            return bool(row[0]) if row is not None else False

    def contribute_to_pool(
        self,
        pack_id: str,
        fy: int,
        segment: str,
        metrics_band: dict[str, str],
        contributor_hash: str,
    ) -> None:
        """Insert anonymised band contribution ONLY when L3 feature enabled and tenant opted in."""
        opt_in = self.has_pool_opt_in()
        require_pool_opt_in(opt_in, feature_enabled=self._pool_feature_enabled)
        with self._tenant_tx() as session:
            session.execute(
                text(
                    """
                    INSERT INTO pool.contributions (
                        pack_id, fy, segment, metrics_band, contributor_hash, opt_in_verified
                    ) VALUES (:pack, :fy, :seg, CAST(:band AS jsonb), :chash, TRUE)
                    """
                ),
                {
                    "pack": pack_id,
                    "fy": int(fy),
                    "seg": segment,
                    "band": json.dumps(metrics_band, sort_keys=True),
                    "chash": contributor_hash,
                },
            )

    def hard_delete(self) -> DeletionReceipt:
        """Cryptographically erase all rows + DEK for this tenant and write a non-PII receipt."""
        with self._tenant_tx() as session:
            res_ws = cast(
                CursorResult[Any],
                session.execute(
                    text("DELETE FROM tenant.workspaces WHERE tenant_id = :tid"),
                    {"tid": self._tenant_id},
                ),
            )
            res_con = cast(
                CursorResult[Any],
                session.execute(
                    text("DELETE FROM tenant.consent_log WHERE tenant_id = :tid"),
                    {"tid": self._tenant_id},
                ),
            )
            res_key = cast(
                CursorResult[Any],
                session.execute(
                    text("DELETE FROM tenant.tenant_keys WHERE tenant_id = :tid"),
                    {"tid": self._tenant_id},
                ),
            )
            session.execute(
                text("DELETE FROM tenant.tenants WHERE tenant_id = :tid"),
                {"tid": self._tenant_id},
            )
            receipt = build_deletion_receipt(
                tenant_id=self._tenant_id,
                deleted_workspaces=int(res_ws.rowcount or 0),
                deleted_consents=int(res_con.rowcount or 0),
                dek_destroyed=(res_key.rowcount or 0) > 0,
            )
            session.execute(
                text(
                    """
                    INSERT INTO tenant.deletion_receipts (
                        receipt_id, tenant_hash, receipt_hash, deleted_workspaces,
                        deleted_consents, dek_destroyed, erased_at_utc
                    ) VALUES (:rid, :th, :rh, :dws, :dcon, :dek, :ts)
                    """
                ),
                {
                    "rid": receipt.receipt_id,
                    "th": receipt.tenant_hash,
                    "rh": receipt.receipt_hash,
                    "dws": receipt.deleted_workspaces,
                    "dcon": receipt.deleted_consents,
                    "dek": receipt.dek_destroyed,
                    "ts": receipt.erased_at_utc,
                },
            )
            return receipt
