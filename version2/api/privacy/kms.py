"""Pluggable KMS envelope encryption (local AES-GCM dev wrapper; cloud KMS swap-ready)."""
from __future__ import annotations

import base64
import os
from dataclasses import dataclass
from typing import Protocol

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_DEK_BYTES = 32
_NONCE_BYTES = 12


@dataclass(frozen=True)
class EncryptedPayload:
    """AES-GCM ciphertext envelope bound to tenant_id via AAD."""

    ciphertext: bytes
    nonce: bytes
    aad_version: int = 1


class KeyWrapper(Protocol):
    """Thin KMS master-key wrapper interface for per-tenant DEK envelope encryption."""

    @property
    def key_id(self) -> str: ...

    def generate_and_wrap_dek(self, tenant_id: str) -> tuple[bytes, bytes]:
        """Return (plaintext_dek, wrapped_dek)."""
        ...

    def unwrap_dek(self, wrapped_dek: bytes, tenant_id: str) -> bytes:
        """Decrypt and return the tenant plaintext DEK."""
        ...


class LocalAESGCMKeyWrapper:
    """Local dev/CI AES-256-GCM master-key wrapper (zero cloud dependency)."""

    def __init__(self, master_key: bytes | None = None, key_id: str = "local-dev-aes256") -> None:
        if master_key is None:
            master_key = os.urandom(_DEK_BYTES)
        if len(master_key) != _DEK_BYTES:
            raise ValueError(f"Master key must be exactly {_DEK_BYTES} bytes")
        self._aead = AESGCM(master_key)
        self._key_id = key_id

    @classmethod
    def from_base64(cls, key_b64: str, key_id: str = "local-env-aes256") -> LocalAESGCMKeyWrapper:
        """Load master key from base64 string; generate ephemeral key if blank."""
        if not key_b64:
            return cls(key_id=key_id)
        return cls(master_key=base64.b64decode(key_b64), key_id=key_id)

    @property
    def key_id(self) -> str:
        return self._key_id

    def _wrap_aad(self, tenant_id: str) -> bytes:
        return f"dek:v1:{tenant_id}".encode()

    def generate_and_wrap_dek(self, tenant_id: str) -> tuple[bytes, bytes]:
        dek = os.urandom(_DEK_BYTES)
        nonce = os.urandom(_NONCE_BYTES)
        ct = self._aead.encrypt(nonce, dek, self._wrap_aad(tenant_id))
        return dek, nonce + ct

    def unwrap_dek(self, wrapped_dek: bytes, tenant_id: str) -> bytes:
        if len(wrapped_dek) <= _NONCE_BYTES:
            raise ValueError("Invalid wrapped DEK payload")
        nonce = wrapped_dek[:_NONCE_BYTES]
        ct = wrapped_dek[_NONCE_BYTES:]
        return self._aead.decrypt(nonce, ct, self._wrap_aad(tenant_id))


def encrypt_with_dek(plaintext: bytes, dek: bytes, tenant_id: str, aad_version: int = 1) -> EncryptedPayload:
    """Encrypt tenant payload with AES-256-GCM bound to tenant_id AAD."""
    nonce = os.urandom(_NONCE_BYTES)
    aad = f"payload:v{aad_version}:{tenant_id}".encode()
    ct = AESGCM(dek).encrypt(nonce, plaintext, aad)
    return EncryptedPayload(ciphertext=ct, nonce=nonce, aad_version=aad_version)


def decrypt_with_dek(payload: EncryptedPayload, dek: bytes, tenant_id: str) -> bytes:
    """Decrypt tenant payload; fails GCM authentication if tenant_id AAD or ciphertext mismatches."""
    aad = f"payload:v{payload.aad_version}:{tenant_id}".encode()
    return AESGCM(dek).decrypt(payload.nonce, payload.ciphertext, aad)


def create_key_wrapper(kms_mode: str = "local", master_key_b64: str = "") -> KeyWrapper:
    """Factory selecting local dev AES-GCM wrapper or raising cleanly for unconfigured cloud KMS."""
    if kms_mode == "local":
        return LocalAESGCMKeyWrapper.from_base64(master_key_b64)
    raise NotImplementedError(
        f"KMS_MODE='{kms_mode}' requires the production cloud KMS adapter (deferred to deployment)."
    )
