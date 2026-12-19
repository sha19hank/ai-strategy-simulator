"""Strict allow-list structured logger preventing user-data leakage into logs."""
from __future__ import annotations

import json
import logging
import re
from typing import Any

# ONLY these metadata keys may ever appear in application logs (Blueprint v3 §20).
ALLOWED_LOG_KEYS: frozenset[str] = frozenset(
    {
        "event",
        "request_id",
        "route",
        "method",
        "status_code",
        "duration_ms",
        "fy",
        "method_version",
        "spec_hash",
        "data_version",
        "mode",
        "error_code",
        "reason",
        "count",
    }
)

# Extra guard: block values that look like raw filenames, emails, or numeric amounts inside strings.
_SUSPICIOUS_VALUE_RE = re.compile(
    r"(\.(xlsx|xls|csv|parquet)\b|@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|₹\s*\d)",
    re.IGNORECASE,
)


class SafeLogger:
    """Allow-list JSON logger that drops forbidden keys and scrubs suspicious string values."""

    def __init__(self, logger: logging.Logger | None = None) -> None:
        self._logger = logger or logging.getLogger("v2.api")

    def emit(self, level: int, event: str, **fields: Any) -> dict[str, Any]:
        """Log strictly allow-listed metadata and return the sanitized record dict."""
        record: dict[str, Any] = {"event": self._sanitize_value("event", event)}
        for key, value in fields.items():
            if key not in ALLOWED_LOG_KEYS:
                continue
            record[key] = self._sanitize_value(key, value)
        self._logger.log(level, json.dumps(record, sort_keys=True, ensure_ascii=True))
        return record

    def _sanitize_value(self, key: str, value: Any) -> Any:
        if isinstance(value, (int, float, bool)) or value is None:
            return value if key in {"status_code", "duration_ms", "fy", "count"} else "[redacted]"
        text = str(value)
        if _SUSPICIOUS_VALUE_RE.search(text):
            return "[redacted]"
        return text[:120]

    def info(self, event: str, **fields: Any) -> dict[str, Any]:
        return self.emit(logging.INFO, event, **fields)

    def warning(self, event: str, **fields: Any) -> dict[str, Any]:
        return self.emit(logging.WARNING, event, **fields)

    def error(self, event: str, **fields: Any) -> dict[str, Any]:
        return self.emit(logging.ERROR, event, **fields)
