"""§8.4 Accounting identity hard gates for CMIE ingestion (abort publish on failure)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from version2.engine import compute_metrics


@dataclass(frozen=True)
class GateResult:
    """Outcome of a single §8.4 accounting identity hard gate."""

    name: str
    passed: bool
    max_residual: float
    tolerance: float
    unit: str
    detail: str


class GateFailureError(RuntimeError):
    """Raised when one or more §8.4 accounting identity gates fail."""

    def __init__(self, failures: list[GateResult]) -> None:
        self.failures = failures
        summary = "; ".join(
            f"{g.name} (max={g.max_residual:.6g} > tol={g.tolerance:.6g} {g.unit})"
            for g in failures
        )
        super().__init__(f"Ingestion aborted — identity gate failure: {summary}")


def _max_abs_diff(lhs: pd.Series, rhs: pd.Series) -> float:
    diff = (lhs - rhs).abs().dropna()
    return float(diff.max()) if not diff.empty else float("inf")


def run_identity_gates(
    industry: pd.DataFrame,
    identity_df: pd.DataFrame,
    published_ref: pd.DataFrame,
    tolerances: dict[str, Any],
    raise_on_fail: bool = True,
) -> list[GateResult]:
    """Run all 6 §8.4 accounting identity hard gates against assembled industry inputs."""
    results: list[GateResult] = []

    # 1. PAT = Total Income + Change in Stock - Total Expenses
    tol_pat = float(tolerances["pat_income_exp_abs_mn"])
    pat_calc = (
        identity_df["total_income"]
        + identity_df["change_in_stock"]
        - identity_df["total_expenses"]
    )
    res_pat = _max_abs_diff(pat_calc, industry["pat"])
    results.append(
        GateResult(
            name="PAT_INCOME_EXP",
            passed=res_pat <= tol_pat,
            max_residual=res_pat,
            tolerance=tol_pat,
            unit="INR mn",
            detail="PAT = total_income + change_in_stock - total_expenses",
        )
    )

    # 2. Total Assets = Total Liabilities
    tol_bs = float(tolerances["assets_eq_liab_abs_mn"])
    res_bs = _max_abs_diff(industry["total_assets"], identity_df["total_liabilities"])
    results.append(
        GateResult(
            name="ASSETS_EQ_LIAB",
            passed=res_bs <= tol_bs,
            max_residual=res_bs,
            tolerance=tol_bs,
            unit="INR mn",
            detail="total_assets = total_liabilities",
        )
    )

    # 3. Sales = Industrial Sales + Non-financial Services Income
    tol_sales = float(tolerances["sales_split_abs_mn"])
    sales_calc = identity_df["industrial_sales"] + identity_df["non_fin_services_income"]
    res_sales = _max_abs_diff(sales_calc, industry["sales"])
    results.append(
        GateResult(
            name="SALES_SPLIT",
            passed=res_sales <= tol_sales,
            max_residual=res_sales,
            tolerance=tol_sales,
            unit="INR mn",
            detail="sales = industrial_sales + non_fin_services_income",
        )
    )

    # 4. PBT - Direct Taxes = PAT (residual ratio vs sales)
    tol_pbt_ratio = float(tolerances["pbt_tax_pat_sales_ratio"])
    pbt_resid_ratio = (
        (industry["pbt"] - industry["income_tax"] - industry["pat"]).abs() / industry["sales"]
    ).dropna()
    max_pbt_ratio = float(pbt_resid_ratio.max()) if not pbt_resid_ratio.empty else float("inf")
    results.append(
        GateResult(
            name="PBT_TAX_PAT",
            passed=max_pbt_ratio <= tol_pbt_ratio,
            max_residual=max_pbt_ratio,
            tolerance=tol_pbt_ratio,
            unit="ratio_of_sales",
            detail="|PBT - direct_taxes - PAT| / sales <= tolerance",
        )
    )

    # 5. 3-factor and 5-factor DuPont reproduce ROE exactly
    tol_dup = float(tolerances["dupont_abs_pp"])
    mc_close = compute_metrics(industry, basis="closing")
    dup3 = (mc_close["at"] * mc_close["pm"] * mc_close["em"] - mc_close["roe"]).abs().dropna()
    dup5 = (
        (
            mc_close["at"]
            * mc_close["ebit_margin"]
            * mc_close["int_burden"]
            * mc_close["tax_burden"]
            * mc_close["em"]
            - mc_close["roe"]
        )
        .abs()
        .dropna()
    )
    max_dup = float(max(dup3.max() if not dup3.empty else np.inf, dup5.max() if not dup5.empty else np.inf))
    results.append(
        GateResult(
            name="DUPONT_3F_5F",
            passed=max_dup <= tol_dup,
            max_residual=max_dup,
            tolerance=tol_dup,
            unit="pp",
            detail="3-factor and 5-factor DuPont identities match ROE",
        )
    )

    # 6. Engine auto ROE matches CMIE published ROE on comparable audited years (avg basis)
    tol_roe = float(tolerances["cmie_roe_parity_pp"])
    mc_auto = compute_metrics(industry, basis="auto", coverage=industry["count"])
    comp_years = mc_auto.index[(mc_auto["basis"] == "average") & (industry["status"] == "audited")]
    common_years = comp_years.intersection(published_ref.index)
    if len(common_years) == 0:
        max_roe_diff = float("inf")
    else:
        max_roe_diff = _max_abs_diff(
            mc_auto.loc[common_years, "roe"],
            published_ref.loc[common_years, "cmie_roe"],
        )
    results.append(
        GateResult(
            name="CMIE_ROE_PARITY",
            passed=max_roe_diff <= tol_roe,
            max_residual=max_roe_diff,
            tolerance=tol_roe,
            unit="pp",
            detail="Engine auto-basis ROE matches CMIE published ROE (comparable audited years)",
        )
    )

    failures = [g for g in results if not g.passed]
    if failures and raise_on_fail:
        raise GateFailureError(failures)
    return results
