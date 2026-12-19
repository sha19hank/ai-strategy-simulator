"""Explicit unit conversions to internal INR million (pure)."""
from __future__ import annotations

import pandas as pd

from .canonical import MONEY_FIELDS

UNIT_TO_RS_MN: dict[str, float | None] = {
    "inr_million": 1.0,
    "inr_crore": 10.0,  # 1 crore = 10 million
    "inr_lakh": 0.1,  # 1 lakh = 0.1 million
    "inr_thousand": 0.001,
    "inr": 1e-6,
    "usd_million": None,  # refused: requires an explicit FX assumption
}


def get_unit_factor(unit: str) -> float:
    """Return multiplier converting `unit` to INR million, or raise ValueError."""
    factor = UNIT_TO_RS_MN.get(unit)
    if factor is None:
        raise ValueError(f"unit '{unit}' not supported; convert to INR first and state the unit")
    return factor


def convert_amount(value: float, unit: str) -> float:
    """Convert a single numeric amount from `unit` to INR million."""
    return float(value) * get_unit_factor(unit)


def to_rs_million(df: pd.DataFrame, unit: str) -> pd.DataFrame:
    """Convert all canonical money columns in `df` from `unit` to INR million."""
    factor = get_unit_factor(unit)
    out = df.copy()
    for col in MONEY_FIELDS:
        if col in out.columns:
            out[col] = pd.to_numeric(out[col], errors="coerce") * factor
    return out
