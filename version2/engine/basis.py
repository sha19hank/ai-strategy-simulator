"""Balance-sheet basis policy (average vs closing) with sample-comparability guard (pure)."""
from __future__ import annotations

import pandas as pd


def average_series(s: pd.Series) -> pd.Series:
    """Two-year arithmetic average of a balance-sheet series (requires prior sorted row)."""
    return (s + s.shift(1)) / 2.0


def basis_policy(
    df: pd.DataFrame,
    coverage: pd.Series | None = None,
    sample_ratio_range: tuple[float, float] = (0.9, 1.1),
) -> pd.Series:
    """Choose 'average' if `y - 1` exists and (when coverage given) sample count ratio
    stays within `sample_ratio_range`; otherwise 'closing'."""
    lo, hi = sample_ratio_range
    out: dict[int, str] = {}
    years = sorted(int(y) for y in df.index)
    year_set = set(years)
    for y in years:
        ok = (y - 1) in year_set
        if ok and coverage is not None:
            curr = coverage.get(y)
            prev = coverage.get(y - 1)
            if pd.isna(curr) or pd.isna(prev) or float(prev) <= 0:
                ok = False
            else:
                ratio = float(curr) / float(prev)
                ok = lo <= ratio <= hi
        out[y] = "average" if ok else "closing"
    return pd.Series(out, dtype="object")
