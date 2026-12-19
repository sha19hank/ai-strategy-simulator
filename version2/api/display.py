"""Server-side CMIE_DISPLAY_MODE gating and strict RFC-8259 JSON sanitization."""
from __future__ import annotations

import math
from typing import Any

import numpy as np

from version2.api.config import DisplayMode

# Raw CMIE rupee aggregate series stripped in `derived_only` public mode (Owner Q1).
RAW_MONEY_KEYS: frozenset[str] = frozenset(
    {
        "sales",
        "total_income",
        "other_income",
        "pbt",
        "finance_cost",
        "depreciation",
        "income_tax",
        "pat",
        "exceptional_items",
        "total_assets",
        "net_worth",
        "total_borrowings",
        "current_assets",
        "current_liabilities",
        "inventories",
        "trade_receivables",
        "cash_and_bank",
        "cfo",
        "rd_expense",
        "mean_firm_sales",
        "raw_aggregates",
    }
)


def sanitize_json(value: Any) -> Any:
    """Recursively convert NaN/Infinity floats to None and numpy scalars to native Python."""
    if value is None or isinstance(value, (bool, str, int)):
        return value
    if isinstance(value, (np.bool_,)):
        return bool(value)
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        f = float(value)
        return f if math.isfinite(f) else None
    if isinstance(value, dict):
        return {str(k): sanitize_json(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [sanitize_json(v) for v in value]
    return value


def filter_display_payload(payload: Any, mode: DisplayMode) -> Any:
    """Strip raw CMIE rupee series keys server-side when mode == 'derived_only'."""
    cleaned = sanitize_json(payload)
    if mode == "full":
        return cleaned
    return _strip_raw_keys(cleaned)


def _strip_raw_keys(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {k: _strip_raw_keys(v) for k, v in obj.items() if k not in RAW_MONEY_KEYS}
    if isinstance(obj, list):
        return [_strip_raw_keys(item) for item in obj]
    return obj
