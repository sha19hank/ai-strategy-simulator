"""Exact ROE attribution math: LMDI, relative DuPont, and two-level attribution (pure)."""
from __future__ import annotations

import math
from collections.abc import Mapping, Sequence

import pandas as pd


def log_mean(a: float, b: float) -> float:
    """Logarithmic mean L(a, b) = (a - b) / (ln a - ln b), with safe relative limit."""
    if a <= 0 or b <= 0:
        raise ValueError(f"log_mean requires strictly positive inputs, got ({a}, {b})")
    if math.isclose(a, b, rel_tol=1e-12, abs_tol=1e-15):
        return float(0.5 * (a + b))
    denom = math.log(a) - math.log(b)
    if denom == 0.0:
        return float(0.5 * (a + b))
    return float((a - b) / denom)


def lmdi(
    m0: Mapping[str, float] | pd.Series,
    m1: Mapping[str, float] | pd.Series,
    factors: Sequence[str] = ("at", "pm", "em"),
) -> dict[str, float]:
    """Additive LMDI ROE-change attribution in percentage points.

    Requires positive ROE and positive factor values in both periods.
    """
    roe0, roe1 = float(m0["roe"]), float(m1["roe"])
    lm = log_mean(roe1, roe0)
    out: dict[str, float] = {}
    for f in factors:
        v0, v1 = float(m0[f]), float(m1[f])
        if v0 <= 0 or v1 <= 0:
            raise ValueError(f"LMDI factor '{f}' must be positive, got ({v0}, {v1})")
        out[f] = lm * math.log(v1 / v0)
    out["total"] = roe1 - roe0
    return out


def relative_dupont(
    mc: Mapping[str, float] | pd.Series,
    mi: Mapping[str, float] | pd.Series,
    factors: Sequence[str] = ("at", "pm", "em"),
) -> dict[str, float]:
    """Log-ratio relative DuPont: ln(ROE_c / ROE_i) = sum_f ln(f_c / f_i)."""
    out = {f: math.log(float(mc[f]) / float(mi[f])) for f in factors}
    out["roe"] = math.log(float(mc["roe"]) / float(mi["roe"]))
    return out


def two_level_attribution(
    mc: pd.DataFrame,
    mi: pd.DataFrame,
    y0: int,
    y1: int,
    factors: Sequence[str] = ("at", "pm", "em"),
) -> pd.DataFrame:
    """Split a company's ROE change into industry-wide and company-specific pp contributions.

    Both frames should use the same balance-sheet basis in `y0` and `y1`.
    Contributions sum exactly to dROE_c.
    """
    lm = log_mean(float(mc.loc[y1, "roe"]), float(mc.loc[y0, "roe"]))
    rows: list[dict[str, float | str]] = []
    for f in factors:
        d_ind = math.log(float(mi.loc[y1, f]) / float(mi.loc[y0, f]))
        d_comp = math.log(float(mc.loc[y1, f]) / float(mc.loc[y0, f]))
        rows.append(
            {
                "factor": f,
                "industry_pp": lm * d_ind,
                "specific_pp": lm * (d_comp - d_ind),
                "total_pp": lm * d_comp,
            }
        )
    table = pd.DataFrame(rows).set_index("factor")
    table.loc["sum"] = table.sum()
    return table
