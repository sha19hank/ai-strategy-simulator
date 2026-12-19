"""Company upload validation checks (pure, returns error/warn/info Issues)."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .canonical import TIERS, Issue


def validate_upload(df: pd.DataFrame) -> list[Issue]:
    """Validate canonical upload frame indexed by `fy` (int), money in INR million."""
    issues: list[Issue] = []
    if df.index.has_duplicates:
        issues.append(Issue("error", "DUP_FY", "duplicate fiscal years in upload"))

    missing_t0 = [col for col in TIERS["T0"] if col not in df.columns or df[col].isna().all()]
    if missing_t0:
        issues.append(Issue("error", "T0_MISSING", f"minimum fields missing: {missing_t0}"))
        return issues

    years = sorted(int(y) for y in df.index)
    if any(b - a != 1 for a, b in zip(years, years[1:], strict=False)):
        issues.append(
            Issue(
                "warn",
                "GAP",
                "fiscal years are not consecutive; average-balance ratios disabled across gaps",
            )
        )

    has_pbt_tax = {"pbt", "income_tax"} <= set(df.columns)
    for fy_raw, row in df.iterrows():
        fy = int(fy_raw)
        sales = row["sales"]
        total_assets = row["total_assets"]
        net_worth = row["net_worth"]
        pat = row["pat"]

        if pd.isna(sales) or pd.isna(total_assets) or not np.isfinite(sales) or not np.isfinite(total_assets):
            issues.append(Issue("error", "NONFINITE", "sales and total_assets must be finite numbers", fy))
            continue
        if total_assets <= 0 or sales <= 0:
            issues.append(Issue("error", "NONPOS", "sales and total_assets must be > 0", fy))
        if pd.notna(net_worth) and net_worth > total_assets * 1.001:
            issues.append(Issue("error", "NW_GT_ASSETS", "net worth exceeds total assets", fy))
        if sales > 0 and pd.notna(pat) and abs(pat) > sales * 1.0 + 1e-9:
            issues.append(
                Issue(
                    "warn",
                    "PAT_GT_SALES",
                    "|PAT| exceeds sales; check units or one-off gains",
                    fy,
                )
            )
        if has_pbt_tax and pd.notna(row.get("pbt")) and pd.notna(row.get("income_tax")) and pd.notna(pat):
            resid = abs(float(row["pbt"]) - float(row["income_tax"]) - float(pat))
            if resid > 0.05 * max(abs(float(pat)), 1e-9) + 0.002 * float(sales):
                issues.append(
                    Issue(
                        "warn",
                        "PBT_TAX_PAT",
                        f"PBT - tax differs from PAT by {resid:,.1f} (minorities/exceptional?)",
                        fy,
                    )
                )
        ca = row.get("current_assets", np.nan)
        if pd.notna(ca) and float(ca) > float(total_assets) * 1.001:
            issues.append(Issue("error", "CA_GT_TA", "current assets exceed total assets", fy))

    # Unit-error detector: >8x jumps in sales or total_assets between consecutive rows
    for col in ("sales", "total_assets"):
        series = pd.to_numeric(df[col], errors="coerce").sort_index()
        ratios = series / series.shift(1)
        for fy_raw, val in ratios.items():
            if pd.notna(val) and np.isfinite(val) and (val > 8 or val < 1 / 8):
                issues.append(
                    Issue(
                        "error",
                        "UNIT_JUMP",
                        f"{col} changes {float(val):.1f}x vs previous year - likely a unit/scale error",
                        int(fy_raw),
                    )
                )

    median_sales = float(pd.to_numeric(df["sales"], errors="coerce").median())
    if pd.notna(median_sales) and (median_sales < 1 or median_sales > 5e6):
        issues.append(
            Issue(
                "warn",
                "MAGNITUDE",
                "median sales outside Rs. 1 mn - 5 trillion; check the unit",
            )
        )
    return issues
