"""Canonical financial metrics, formula parity, bounded HHI, and EVA range (pure)."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .basis import average_series, basis_policy


def _safe_div(num: pd.Series, den: pd.Series, valid: pd.Series | None = None) -> pd.Series:
    """Element-wise division returning NaN where denominator is zero/invalid (no inf/warnings)."""
    n_arr = pd.to_numeric(num, errors="coerce").to_numpy(dtype=float)
    d_arr = pd.to_numeric(den, errors="coerce").to_numpy(dtype=float)
    mask = np.isfinite(n_arr) & np.isfinite(d_arr) & (d_arr != 0.0)
    if valid is not None:
        mask &= valid.to_numpy(dtype=bool)
    out = np.full(len(num), np.nan, dtype=float)
    np.divide(n_arr, d_arr, out=out, where=mask)
    return pd.Series(out, index=num.index)


def compute_metrics(
    df: pd.DataFrame,
    basis: pd.Series | str = "auto",
    coverage: pd.Series | None = None,
    sample_ratio_range: tuple[float, float] = (0.9, 1.1),
) -> pd.DataFrame:
    """Compute canonical metrics from canonical inputs (INR million). Pure function.

    Applies ADR 0002 fixes:
      - #1: `cfo_pat_flag` prevents double-negative CFO/PAT from reading positive/Green.
      - #2: `icr_flag` prevents division-by-zero `inf` when finance_cost == 0.
    """
    d = df.sort_index().copy()

    def g(col: str) -> pd.Series:
        if col in d.columns:
            return pd.to_numeric(d[col], errors="coerce")
        return pd.Series(np.nan, index=d.index, dtype=float)

    if isinstance(basis, str):
        bas = (
            basis_policy(d, coverage, sample_ratio_range=sample_ratio_range)
            if basis == "auto"
            else pd.Series(basis, index=d.index, dtype="object")
        )
    else:
        bas = basis.reindex(d.index).fillna("closing")

    ta_raw = g("total_assets")
    nw_raw = g("net_worth")
    assets_basis = pd.Series(
        np.where(bas == "average", average_series(ta_raw), ta_raw), index=d.index, dtype=float
    )
    nw_basis = pd.Series(
        np.where(bas == "average", average_series(nw_raw), nw_raw), index=d.index, dtype=float
    )

    sales = g("sales")
    pat = g("pat")
    pbt = g("pbt")
    fin_cost = g("finance_cost")
    depr = g("depreciation")
    other_inc = g("other_income")
    exc = g("exceptional_items").fillna(0.0)
    cfo = g("cfo")

    m = pd.DataFrame(index=d.index)
    m["basis"] = bas
    m["roe"] = _safe_div(pat, nw_basis) * 100.0
    m["pm"] = _safe_div(pat, sales) * 100.0
    m["at"] = _safe_div(sales, assets_basis)
    m["em"] = _safe_div(assets_basis, nw_basis)
    m["roa"] = _safe_div(pat, assets_basis) * 100.0

    ebit = pbt + fin_cost
    m["ebit_margin"] = _safe_div(ebit, sales) * 100.0
    m["int_burden"] = _safe_div(pbt, ebit)
    m["tax_burden"] = _safe_div(pat, pbt)

    core_op = ebit + depr - other_inc - exc
    m["op_margin"] = _safe_div(core_op, sales) * 100.0
    m["de"] = _safe_div(g("total_borrowings"), nw_raw)
    m["current_ratio"] = _safe_div(g("current_assets"), g("current_liabilities"))

    # ADR 0002 #2: safe ICR with explicit debt-free / loss-no-interest flags (no inf)
    icr_valid = fin_cost > 0
    m["icr"] = _safe_div(ebit, fin_cost, valid=icr_valid)
    m["icr_flag"] = np.select(
        [
            ebit.isna() | fin_cost.isna(),
            (fin_cost == 0) & (ebit >= 0),
            (fin_cost == 0) & (ebit < 0),
            fin_cost < 0,
        ],
        ["missing", "debt_free", "loss_no_interest", "not_meaningful"],
        default="ok",
    )

    # ADR 0002 #1: safe CFO/PAT preventing double-negative false positives
    cfo_pat_valid = pat > 0
    m["cfo_pat"] = _safe_div(cfo, pat, valid=cfo_pat_valid)
    m["cfo_pat_flag"] = np.select(
        [
            cfo.isna() | pat.isna(),
            (pat <= 0) & (cfo < 0),
            (pat <= 0) & (cfo >= 0),
        ],
        ["missing", "loss_and_cash_burn", "not_meaningful"],
        default="ok",
    )

    m["rd_sales"] = _safe_div(g("rd_expense"), sales) * 100.0
    m["inv_days"] = _safe_div(g("inventories"), sales) * 365.0
    m["rec_days"] = _safe_div(g("trade_receivables"), sales) * 365.0

    # Industry rows must use matched-sample like-for-like YoY growth when available
    if "sales_growth_lfl" in d.columns:
        m["sales_growth"] = pd.to_numeric(d["sales_growth_lfl"], errors="coerce")
    else:
        m["sales_growth"] = (_safe_div(sales, sales.shift(1)) - 1.0) * 100.0

    m["roe_flag"] = np.select(
        [nw_raw <= 0, (nw_raw > 0) & (nw_raw / ta_raw < 0.05), pat < 0],
        ["not_meaningful", "unstable", "loss_making"],
        default="ok",
    )
    return m


def roe_identity_error(m: pd.DataFrame) -> float:
    """Return max |ROE - AT * PM * EM| in percentage points."""
    reconstructed = m["at"] * m["pm"] * m["em"]
    diff = (reconstructed - m["roe"]).abs().dropna()
    return float(diff.max()) if not diff.empty else 0.0


def bounded_hhi(panel_shares_pct: list[float] | pd.Series) -> dict[str, float]:
    """Compute exact lower/upper HHI bounds (0-10,000 scale) under the largest-firm assumption."""
    shares = [float(s) for s in panel_shares_pct if pd.notna(s) and float(s) >= 0.0]
    if not shares:
        return {"hhi_lower": 0.0, "hhi_upper": 0.0, "panel_coverage_pct": 0.0, "s_max_pct": 0.0}
    panel_sum = sum(shares)
    if panel_sum > 100.0 + 1e-6:
        raise ValueError(f"Panel shares exceed 100% ({panel_sum:.2f}%)")
    s_max = max(shares)
    hhi_lower = sum(s * s for s in shares)
    residual = max(0.0, 100.0 - panel_sum)
    hhi_upper = min(10000.0, hhi_lower + residual * s_max)
    return {
        "hhi_lower": float(hhi_lower),
        "hhi_upper": float(hhi_upper),
        "panel_coverage_pct": float(panel_sum),
        "s_max_pct": float(s_max),
    }


def share_vs_growth_delta(share_prev_pct: float, g_firm: float, g_market: float) -> float:
    """Approximate market-share change (pp) from firm vs market growth rates (decimal)."""
    if 1.0 + g_market == 0.0:
        raise ValueError("g_market cannot equal -1.0")
    return float(share_prev_pct * (g_firm - g_market) / (1.0 + g_market))


def roic_eva_range(
    ebit: float,
    effective_tax_rate: float,
    avg_capital_employed: float,
    wacc_band_pct: tuple[float, float] = (10.0, 13.0),
) -> dict[str, float]:
    """Compute proxy ROIC (%) and EVA sensitivity range over an assumed WACC band."""
    if avg_capital_employed <= 0:
        raise ValueError("avg_capital_employed must be > 0")
    nopat = ebit * (1.0 - effective_tax_rate)
    roic_pct = nopat / avg_capital_employed * 100.0
    w_lo, w_hi = wacc_band_pct
    return {
        "roic_pct": float(roic_pct),
        "spread_low_pct": float(roic_pct - w_hi),
        "spread_high_pct": float(roic_pct - w_lo),
        "eva_low": float((roic_pct - w_hi) / 100.0 * avg_capital_employed),
        "eva_high": float((roic_pct - w_lo) / 100.0 * avg_capital_employed),
    }
