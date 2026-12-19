"""Canonical data models, constants, enums, and benchmark contracts for V2 engine."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

ENGINE_VERSION = "0.2.0"

MONEY_FIELDS: tuple[str, ...] = (
    "sales",
    "pat",
    "total_assets",
    "net_worth",
    "pbt",
    "finance_cost",
    "depreciation",
    "other_income",
    "income_tax",
    "exceptional_items",
    "total_borrowings",
    "current_assets",
    "current_liabilities",
    "inventories",
    "trade_receivables",
    "cash_and_bank",
    "cfo",
    "capex",
    "rd_expense",
    "employee_cost",
    "raw_material_cost",
    "power_fuel",
    "selling_distribution",
    "export_revenue",
)

TIERS: dict[str, tuple[str, ...]] = {
    "T0": ("sales", "pat", "total_assets", "net_worth"),
    "T1": (
        "pbt",
        "finance_cost",
        "depreciation",
        "other_income",
        "income_tax",
        "total_borrowings",
        "current_assets",
        "current_liabilities",
        "inventories",
        "trade_receivables",
        "cash_and_bank",
    ),
    "T2": (
        "cfo",
        "capex",
        "rd_expense",
        "employee_cost",
        "raw_material_cost",
        "power_fuel",
        "selling_distribution",
        "exceptional_items",
    ),
    "T3": ("export_revenue",),
}

Colour = Literal["Green", "Yellow", "Red", "n/a"]
OverallSignal = Literal["Green", "Yellow", "Red", "Insufficient evidence"]
ConfidenceLabel = Literal["High", "Medium", "Low", "Insufficient evidence"]
DispersionSource = Literal["industry_history", "peer_pool"]
BasisMode = Literal["average", "closing"]
BenchmarkLevel = Literal["L0_L1", "L2_peer", "L3_pool"]


@dataclass(frozen=True)
class Issue:
    """Validation finding for a company upload."""

    level: Literal["error", "warn", "info"]
    code: str
    msg: str
    fy: int | None = None


class Provenance(BaseModel):
    """Deterministic provenance attached to every rating result."""

    model_config = ConfigDict(frozen=True)

    method_version: str
    spec_hash: str
    engine_version: str = ENGINE_VERSION
    data_version: str = "unknown"
    benchmark_id: str = "unspecified"
    dispersion_source: DispersionSource = "industry_history"
    dispersion_basis: BasisMode = "closing"


class ResolvedIndicatorBenchmark(BaseModel):
    """Pre-resolved benchmark statistics for a single indicator-year."""

    model_config = ConfigDict(frozen=True)

    value: float
    sigma: float
    n_obs: int


class ResolvedBenchmark(BaseModel):
    """Decoupled benchmark contract passed to rate_company() (ADR 0002 #5).

    Built by BenchmarkProvider (L0/L1/L2/L3) or build_industry_benchmark() so
    rate_company() genuinely honours peer_pool sigma, kappa, rel_floor, and provenance.
    """

    model_config = ConfigDict(frozen=True)

    fy: int
    benchmark_id: str
    data_version: str = "unknown"
    level: BenchmarkLevel = "L0_L1"
    dispersion_source: DispersionSource = "industry_history"
    dispersion_basis: BasisMode = "closing"
    basis_by_fy: dict[int, BasisMode] = Field(default_factory=dict)
    coverage_ratio: float
    status: str
    mean_firm_sales: float
    em_benchmark: float | None = None
    roa_benchmark: float | None = None
    indicators: dict[str, ResolvedIndicatorBenchmark]


class Insight(BaseModel):
    """Template-rendered, rule-based structured insight (no LLM)."""

    model_config = ConfigDict(frozen=True)

    code: str
    severity: Literal["info", "attention", "critical"]
    title: str
    body: str
    related_metrics: tuple[str, ...] = ()
    metadata: dict[str, Any] = Field(default_factory=dict)
