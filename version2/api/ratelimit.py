"""Simple in-memory sliding-window rate limiter with injectable clock."""
from __future__ import annotations

import threading
import time
from collections import deque
from collections.abc import Callable


class RateLimitExceeded(RuntimeError):
    """Raised when a client exceeds the configured request rate."""


class RateLimiter:
    """Thread-safe sliding-window per-key rate limiter."""

    def __init__(
        self,
        max_requests: int = 60,
        window_seconds: float = 60.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if max_requests <= 0 or window_seconds <= 0:
            raise ValueError("max_requests and window_seconds must be > 0")
        self._max = max_requests
        self._window = window_seconds
        self._clock = clock
        self._buckets: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> None:
        """Record a hit for `key` or raise RateLimitExceeded."""
        now = self._clock()
        cutoff = now - self._window
        with self._lock:
            dq = self._buckets.setdefault(key, deque())
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= self._max:
                raise RateLimitExceeded(f"Rate limit exceeded ({self._max}/{self._window:.0f}s)")
            dq.append(now)
