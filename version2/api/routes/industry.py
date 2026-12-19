"""Public read-only industry, benchmark, methodology, and template routes (M4)."""
from __future__ import annotations

import csv
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse, PlainTextResponse

from version2.api.display import RAW_MONEY_KEYS, filter_display_payload
from version2.api.errors import ApiProblemError
from version2.benchmarks import IndustryBenchmarkProvider
from version2.engine import (
    TIERS,
    UNLOCK,
    compute_metrics,
    lmdi,
    load_rating_spec,
    load_yaml_spec,
)

V2_ROOT = Path(__file__).resolve().parents[2]
SPECS_DIR = V2_ROOT / "specs"
REF_KIT_DIR = V2_ROOT / "reference_kit"

router = APIRouter()

_ALLOWED_INDUSTRIES = frozenset({"pharma_in"})
_TEMPLATE_FILES: dict[str, str] = {
    "minimum": "upload_template_minimum.csv",
    "full": "upload_template_full.csv",
}
_DERIVED_METRICS = (
    "roe",
    "pm",
    "op_margin",
    "ebit_margin",
    "int_burden",
    "tax_burden",
    "at",
    "em",
    "roa",
    "de",
    "icr",
    "current_ratio",
    "cfo_pat",
    "rd_sales",
    "inv_days",
    "rec_days",
    "sales_growth",
)


def _check_industry(industry_id: str) -> None:
    if industry_id not in _ALLOWED_INDUSTRIES:
        raise ApiProblemError(
            status=404,
            code="INDUSTRY_NOT_FOUND",
            title="Industry pack not found",
            detail=f"Unknown industry '{industry_id}'. Available: {sorted(_ALLOWED_INDUSTRIES)}",
        )


def _get_repo_and_mode(request: Request) -> tuple[Any, Any]:
    return request.app.state.benchmark_repo, request.app.state.settings.cmie_display_mode


@router.get("/health", tags=["system"])
def health(request: Request) -> dict[str, Any]:
    """Liveness endpoint reporting active display mode and API version."""
    settings = request.app.state.settings
    return {
        "status": "ok",
        "version": "0.2.0",
        "cmie_display_mode": settings.cmie_display_mode,
    }


@router.get("/v1/industries/{industry_id}/overview", tags=["industry"])
def industry_overview(industry_id: str, request: Request) -> JSONResponse:
    """Industry intelligence overview: signals, DuPont, HHI bounds, regime breaks, coverage."""
    _check_industry(industry_id)
    repo, mode = _get_repo_and_mode(request)
    ind = repo.get_industry_inputs()
    pub = repo.get_published_reference()
    hhi = repo.get_market_share_hhi()
    manifest = repo.get_manifest()
    pack, pack_hash = load_yaml_spec(SPECS_DIR / "industry_packs" / "pharma_in.yaml")
    spec = load_rating_spec()

    m_auto = compute_metrics(ind, basis="auto", coverage=ind["count"])
    m_close = compute_metrics(ind, basis="closing")
    audited_years = [int(y) for y, s in ind["status"].items() if s == "audited"]
    headline_fy = max(audited_years) if audited_years else int(ind.index.max())
    provisional_years = [int(y) for y, s in ind["status"].items() if s == "provisional"]

    # 3-factor LMDI across earliest -> latest audited year (closing basis for like-for-like safety)
    y0 = min(audited_years) if audited_years else int(ind.index.min())
    y1 = headline_fy
    lmdi_summary: dict[str, float] | None = None
    if y1 > y0 and float(m_close.loc[y0, "roe"]) > 0 and float(m_close.loc[y1, "roe"]) > 0:
        lmdi_summary = lmdi(m_close.loc[y0], m_close.loc[y1], factors=("at", "pm", "em"))

    series: list[dict[str, Any]] = []
    for fy_raw in sorted(ind.index):
        fy = int(fy_raw)
        row: dict[str, Any] = {
            "fy": fy,
            "count": int(ind.loc[fy, "count"]),
            "coverage_ratio": float(ind.loc[fy, "coverage_ratio"]),
            "status": str(ind.loc[fy, "status"]),
            "basis": str(m_auto.loc[fy, "basis"]),
            "cmie_roe_target": float(pub.loc[fy, "cmie_roe"]) if fy in pub.index else None,
        }
        for col in _DERIVED_METRICS:
            val = m_auto.loc[fy, col] if col in m_auto.columns else None
            row[col] = float(val) if val is not None and pd.notna(val) else None
        if mode == "full":
            row["raw_aggregates"] = {
                k: float(ind.loc[fy, k]) for k in ind.columns if k in RAW_MONEY_KEYS
            }
        series.append(row)

    headline = next((r for r in series if r["fy"] == headline_fy), {})
    payload: dict[str, Any] = {
        "industry_id": industry_id,
        "display_name": pack.get("display_name", industry_id),
        "cmie_display_mode": mode,
        "headline_fy": headline_fy,
        "headline_signals": headline,
        "lmdi_3f_closing": {
            "y0": y0,
            "y1": y1,
            "components_pp": lmdi_summary,
        },
        "coverage_ribbon": [
            {
                "fy": int(y),
                "count": int(ind.loc[y, "count"]),
                "coverage_ratio": float(ind.loc[y, "coverage_ratio"]),
                "status": str(ind.loc[y, "status"]),
            }
            for y in sorted(ind.index)
        ],
        "provisional_years": provisional_years,
        "bounded_hhi": hhi.to_dict(orient="records") if not hhi.empty else [],
        "regime_breaks": pack.get("regime_breaks", []),
        "caveats": pack.get("caveats", []),
        "wacc_band_pct": pack.get("benchmark_defaults", {}).get("wacc_band_pct", [10.0, 13.0]),
        "series": series,
        "provenance": {
            "data_version": manifest.get("data_version", "unknown"),
            "pack_spec_hash": pack_hash,
            "method_version": spec.method_version,
            "spec_hash": spec.spec_hash,
        },
    }
    return JSONResponse(content=filter_display_payload(payload, mode))


@router.get("/v1/industries/{industry_id}/metrics/{metric}", tags=["industry"])
def industry_metric_series(industry_id: str, metric: str, request: Request) -> JSONResponse:
    """Return annual time series for a metric; blocks raw CMIE rupee series in derived_only mode."""
    _check_industry(industry_id)
    repo, mode = _get_repo_and_mode(request)

    if metric in RAW_MONEY_KEYS and mode == "derived_only":
        raise ApiProblemError(
            status=403,
            code="CMIE_RAW_SERIES_RESTRICTED",
            title="Raw CMIE series restricted",
            detail=(
                f"Metric '{metric}' is a raw CMIE rupee aggregate and is withheld in "
                "'derived_only' display mode."
            ),
        )

    ind = repo.get_industry_inputs()
    m_auto = compute_metrics(ind, basis="auto", coverage=ind["count"])

    if metric in _DERIVED_METRICS:
        points = [
            {
                "fy": int(y),
                "value": float(m_auto.loc[y, metric]) if pd.notna(m_auto.loc[y, metric]) else None,
                "basis": str(m_auto.loc[y, "basis"]),
                "status": str(ind.loc[y, "status"]),
                "coverage_ratio": float(ind.loc[y, "coverage_ratio"]),
            }
            for y in sorted(ind.index)
        ]
    elif metric in RAW_MONEY_KEYS and metric in ind.columns and mode == "full":
        points = [
            {
                "fy": int(y),
                "value": float(ind.loc[y, metric]) if pd.notna(ind.loc[y, metric]) else None,
                "unit": "inr_million",
                "status": str(ind.loc[y, "status"]),
                "coverage_ratio": float(ind.loc[y, "coverage_ratio"]),
            }
            for y in sorted(ind.index)
        ]
    else:
        raise ApiProblemError(
            status=404,
            code="METRIC_NOT_FOUND",
            title="Metric not found",
            detail=f"Unknown metric '{metric}'.",
        )

    payload = {
        "industry_id": industry_id,
        "metric": metric,
        "cmie_display_mode": mode,
        "points": points,
    }
    return JSONResponse(content=filter_display_payload(payload, mode))


@router.get("/v1/industries/{industry_id}/benchmarks", tags=["benchmarks"])
def industry_benchmarks(
    industry_id: str,
    request: Request,
    fy: int = Query(default=2025, ge=2000, le=2100),
) -> JSONResponse:
    """Return resolved L0/L1 benchmark center, sigma, tau, coverage, and provenance."""
    _check_industry(industry_id)
    repo, mode = _get_repo_and_mode(request)
    spec = load_rating_spec()
    ind_map = spec.indicator_map()
    provider = IndustryBenchmarkProvider(repo=repo, spec=spec)

    ind = repo.get_industry_inputs()
    if fy not in ind.index:
        raise ApiProblemError(
            status=404,
            code="FY_NOT_FOUND",
            title="Fiscal year not available",
            detail=f"Fiscal year {fy} not found in industry snapshot.",
        )

    bench, meta = provider.resolve(fy=fy)
    indicators_out: dict[str, Any] = {}
    for ind_id, entry in bench.indicators.items():
        ispec = ind_map.get(ind_id)
        if ispec is not None:
            tau = max(
                spec.kappa_history * entry.sigma,
                ispec.floor,
                spec.rel_floor * abs(entry.value),
            )
            direction = ispec.direction
            pillar = ispec.pillar
            floor = ispec.floor
        else:
            tau = max(spec.kappa_history * entry.sigma, 1.0, spec.rel_floor * abs(entry.value))
            direction = 1
            pillar = "profitability"
            floor = 1.0
        indicators_out[ind_id] = {
            "pillar": pillar,
            "direction": direction,
            "value": entry.value,
            "sigma": entry.sigma,
            "floor": floor,
            "tau": tau,
            "n_obs": entry.n_obs,
        }

    payload: dict[str, Any] = {
        "industry_id": industry_id,
        "fy": bench.fy,
        "benchmark_id": bench.benchmark_id,
        "level": bench.level,
        "dispersion_source": bench.dispersion_source,
        "dispersion_basis": bench.dispersion_basis,
        "coverage_ratio": bench.coverage_ratio,
        "status": bench.status,
        "mean_firm_sales": bench.mean_firm_sales,
        "em_benchmark": bench.em_benchmark,
        "roa_benchmark": bench.roa_benchmark,
        "cmie_display_mode": mode,
        "provider_meta": meta,
        "indicators": indicators_out,
        "provenance": {
            "data_version": bench.data_version,
            "method_version": spec.method_version,
            "spec_hash": spec.spec_hash,
        },
    }
    return JSONResponse(content=filter_display_payload(payload, mode))


@router.get("/v1/methodology/spec/{version}", tags=["methodology"])
def methodology_spec(version: str) -> JSONResponse:
    """Return the versioned rating YAML specification and its deterministic SHA-256 hash."""
    spec_file = SPECS_DIR / f"rating_spec_{version}.yaml"
    if not spec_file.is_file():
        raise ApiProblemError(
            status=404,
            code="SPEC_NOT_FOUND",
            title="Specification version not found",
            detail=f"No rating spec found for version '{version}'.",
        )
    raw, spec_hash = load_yaml_spec(spec_file)
    registry, registry_hash = load_yaml_spec(SPECS_DIR / "metric_registry.yaml")
    return JSONResponse(
        content={
            "version": version,
            "spec_hash": spec_hash,
            "spec": raw,
            "metric_registry_hash": registry_hash,
            "metric_count": len(registry.get("metrics", {})),
        }
    )


@router.get("/v1/data-requirements", tags=["methodology"])
def data_requirements() -> JSONResponse:
    """Return canonical upload field dictionary, tier structure, and unlock rules."""
    dict_path = REF_KIT_DIR / "field_dictionary.csv"
    fields: list[dict[str, str]] = []
    if dict_path.is_file():
        with dict_path.open("r", encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                fields.append(dict(row))
    return JSONResponse(
        content={
            "tiers": {k: list(v) for k, v in TIERS.items()},
            "unlock_rules": {
                k: {"required_fields": list(req), "min_years": ny}
                for k, (req, ny) in UNLOCK.items()
            },
            "fields": fields,
        }
    )


@router.get("/v1/templates/{tier}.csv", tags=["methodology"])
def download_template(tier: str) -> PlainTextResponse:
    """Download CSV upload template (`minimum` or `full`)."""
    filename = _TEMPLATE_FILES.get(tier)
    if filename is None:
        raise ApiProblemError(
            status=404,
            code="TEMPLATE_NOT_FOUND",
            title="Template not found",
            detail=f"Unknown template '{tier}'. Available: {sorted(_TEMPLATE_FILES)}",
        )
    path = REF_KIT_DIR / filename
    return PlainTextResponse(
        content=path.read_text(encoding="utf-8"),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
