"""Thread-safe in-memory TTL session store (zero disk/database persistence)."""
from __future__ import annotations

import secrets
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class EphemeralSession:
    """Transient in-memory analysis session."""

    session_id: str
    payload: dict[str, Any]
    expires_at: float


class EphemeralSessionStore:
    """Default privacy-mode store: memory only, 60-min TTL, immediate wipe on delete."""

    def __init__(
        self,
        ttl_seconds: int = 3600,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds must be > 0")
        self._ttl = float(ttl_seconds)
        self._clock = clock
        self._store: dict[str, EphemeralSession] = {}
        self._lock = threading.Lock()

    def create(self, payload: dict[str, Any]) -> EphemeralSession:
        """Store a copy of `payload` in memory and return its expiring session handle."""
        now = self._clock()
        sid = secrets.token_urlsafe(24)
        session = EphemeralSession(session_id=sid, payload=dict(payload), expires_at=now + self._ttl)
        with self._lock:
            self._purge_locked(now)
            self._store[sid] = session
        return session

    def get(self, session_id: str) -> EphemeralSession | None:
        """Return active session or None if missing/expired."""
        now = self._clock()
        with self._lock:
            self._purge_locked(now)
            return self._store.get(session_id)

    def delete(self, session_id: str) -> bool:
        """Immediately erase a session from memory."""
        with self._lock:
            return self._store.pop(session_id, None) is not None

    def purge_expired(self) -> int:
        """Sweep expired sessions and return count removed."""
        now = self._clock()
        with self._lock:
            return self._purge_locked(now)

    def _purge_locked(self, now: float) -> int:
        expired = [sid for sid, sess in self._store.items() if sess.expires_at <= now]
        for sid in expired:
            del self._store[sid]
        return len(expired)

    def __len__(self) -> int:
        with self._lock:
            return len(self._store)
