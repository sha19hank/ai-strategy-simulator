"""G/Y/R rating engine, tolerance bands, MC probabilities, and confidence (pure).

Implements all 7 ADR 0002 fixes while preserving reference_kit compatibility:
  #1 Double-negative CFO/PAT flagged `loss_and_cash_burn` (never Green).
  #2 Debt-free ICR emits JSON-safe `null` + `flag: "debt_free"` (no inf).
  #3 User `statement_status` combined into `vintage` as min(benchmark, user).
  #4 Thresholds loaded from YAML via `engine.spec` with SHA-256 `spec_hash`.
  #5 Decoupled `ResolvedBenchmark` contract replaces unused `peer_pool` argument.
  #6 Explicit `dispersion_basis` configurable via YAML and exposed in output metadata.
  #7 `comparability()` docstring aligned with Blueprint v3 heuristic `H4`.
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

from .basis import basis_policy
from .canonical import (
    ENGINE_VERSION,
    BasisMode,
    DispersionSource,
    ResolvedBenchmark,
    ResolvedIndicatorBenchmark,
)
from .metrics import compute_metrics
from .spec import IndicatorSpec, RatingSpec, load_rating_spec

COLOUR_SCORE: dict[str, int] = {"Green": 1, "Yellow": 0, "Red": -1}

_USER_STATUS_ALIASES: dict[str, str] = {
    "audited": "audited",
    "unaudited": "user_unaudited",
    "user_unaudited": "user_unaudited",
    "provisional": "provisional",
    "forecast_family": "forecast_family",
}


def _finite_or_none(value: float | None) -> float | None:
    if value is None:
        return None
    f = float(value)
    return f if math.isfinite(f) else None


def _get_spec(spec: RatingSpec | None) -> RatingSpec:
    return spec if spec is not None else load_rating_spec()


def robust_sigma(history: pd.Series) -> float:
    """MAD-scaled robust dispersion: 1.4826 * median(|h - median(h)|)."""
    vals = pd.to_numeric(history, errors="coerce").dropna().to_numpy(dtype=float)
    if vals.size == 0:
        return float("nan")
    med = float(np.median(vals))
    return 1.4826 * float(np.median(np.abs(vals - med)))


def classify(gap: float, tau: float) -> str:
    """Classify directional gap against tolerance band tau."""
    if gap > tau:
        return "Green"
    if gap < -tau:
        return "Red"
    return "Yellow"


def rate_indicator(
    x: float,
    bench: float,
    ind_spec: IndicatorSpec,
    sigma: float,
    coverage: float,
    dispersion_source: DispersionSource = "industry_history",
    spec: RatingSpec | None = None,
    n_mc: int | None = None,
    seed: int | None = None,
) -> dict[str, Any]:
    """Rate a single numeric indicator against a benchmark with MC stability probs."""
    rs = _get_spec(spec)
    kappa = rs.kappa_history if dispersion_source == "industry_history" else rs.kappa_peer
    rel = rs.rel_floor * abs(bench) if dispersion_source == "industry_history" else 0.0
    tau = max(kappa * sigma, ind_spec.floor, rel)
    direction = ind_spec.direction

    if direction == 0:
        return {
            "value": _finite_or_none(x),
            "benchmark": _finite_or_none(bench),
            "gap": _finite_or_none(x - bench),
            "tau": _finite_or_none(tau),
            "colour": "n/a",
            "probs": {},
            "modal_prob": 1.0,
            "dispersion_source": dispersion_source,
            "x_to_green": 0.0,
        }

    gap = direction * (x - bench)
    colour = classify(gap, tau)

    draws = rs.mc_draws if n_mc is None else n_mc
    rng = np.random.default_rng(rs.mc_seed if seed is None else seed)
    k_lo, k_hi = rs.mc_kappa_range
    k_mult = rng.uniform(k_lo, k_hi, draws)
    sd_b = rs.coverage_heuristic_lambda * sigma * (1.0 - min(coverage, 1.0))
    b_draws = bench + rng.normal(0.0, sd_b, draws)
    taus = np.maximum(np.maximum(kappa * k_mult * sigma, ind_spec.floor), rel)
    gaps = direction * (x - b_draws)
    cols = np.where(gaps > taus, 1, np.where(gaps < -taus, -1, 0))
    probs = {
        "Green": float((cols == 1).mean()),
        "Yellow": float((cols == 0).mean()),
        "Red": float((cols == -1).mean()),
    }
    to_green = max(0.0, tau - gap) * direction if colour != "Green" else 0.0
    out: dict[str, Any] = {
        "value": _finite_or_none(x),
        "benchmark": _finite_or_none(bench),
        "gap": _finite_or_none(gap),
        "tau": _finite_or_none(tau),
        "colour": colour,
        "probs": probs,
        "modal_prob": max(probs.values()),
        "dispersion_source": dispersion_source,
        "x_to_green": _finite_or_none(to_green),
    }
    if ind_spec.critical_floor is not None and direction == 1 and x < ind_spec.critical_floor:
        out["critical_breach"] = True
    return out


def comparability(
    company_sales: float,
    industry_mean_firm_sales: float,
    declared_segment: str | None = None,
    spec: RatingSpec | None = None,
) -> float:
    """Reference-class fit in [0, 1] (Blueprint v3 heuristic H4, to be calibrated).

    Size term: 1 at equal size, falling linearly to 0 at `size_orders_of_magnitude_to_zero`
    apart; blended with `size_weight` so size alone never zeroes the score.
    Segment term: 1.0 for 'mixed' or 'formulations_domestic'; 0.85 other declared; 0.8 undeclared.
    """
    rs = _get_spec(spec)
    if company_sales <= 0 or industry_mean_firm_sales <= 0:
        return 0.0
    log_dist = abs(math.log10(company_sales / industry_mean_firm_sales))
    size = max(0.0, 1.0 - log_dist / rs.fit_size_orders_to_zero)
    if declared_segment is None:
        seg = rs.fit_segment_undeclared
    elif declared_segment in ("mixed", "formulations_domestic"):
        seg = rs.fit_segment_mixed_or_domestic
    else:
        seg = rs.fit_segment_other_declared
    w = rs.fit_size_weight
    return float(min(1.0, size * w + (1.0 - w)) * seg)


def confidence(components: dict[str, float], spec: RatingSpec | None = None) -> tuple[float, str]:
    """Geometric-mean confidence score across components with per-component hard floor."""
    rs = _get_spec(spec)
    vals = [max(1e-6, min(1.0, float(v))) for v in components.values()]
    score = float(np.exp(np.mean(np.log(vals))))
    if score >= rs.confidence_high:
        label = "High"
    elif score >= rs.confidence_medium:
        label = "Medium"
    else:
        label = "Low"
    if min(vals) < rs.confidence_hard_floor:
        label = "Insufficient evidence"
    return score, label


def aggregate_pillars(
    rows: dict[str, dict[str, Any]],
    spec: RatingSpec | None = None,
) -> dict[str, Any]:
    """Aggregate indicator ratings into pillar and overall signals with safety gates."""
    rs = _get_spec(spec)
    ids = rs.indicator_map()
    ids["roa"] = IndicatorSpec("roa", "profitability", 1, 1.0)

    pillars: dict[str, list[tuple[str, dict[str, Any]]]] = {}
    for ind_id, row in rows.items():
        if ids[ind_id].direction == 0 or row["colour"] == "n/a":
            continue
        pillars.setdefault(ids[ind_id].pillar, []).append((ind_id, row))

    out: dict[str, dict[str, Any]] = {}
    for pillar, items in pillars.items():
        score = float(np.mean([COLOUR_SCORE[r["colour"]] for _, r in items]))
        if score > rs.pillar_green_above:
            col = "Green"
        elif score < rs.pillar_red_below:
            col = "Red"
        else:
            col = "Yellow"
        gated = any(bool(r.get("critical_breach")) for _, r in items)
        if gated and col == "Green":
            col = "Yellow"
        out[pillar] = {"score": score, "colour": col, "n": len(items), "gated": gated}

    cols = [v["colour"] for v in out.values()]
    n_green = cols.count("Green")
    n_red = cols.count("Red")

    if len(out) < rs.insufficient_if_pillars_below:
        overall = "Insufficient evidence"
    elif (rs.red_if_strength_red and out.get("strength", {}).get("colour") == "Red") or (
        n_red >= rs.red_if_red_pillars_at_least
    ):
        overall = "Red"
    elif (
        out.get("profitability", {}).get("colour", "Yellow") != "Red"
        and out.get("strength", {}).get("colour", "Yellow") != "Red"
        and n_green >= rs.green_requires_green_pillars_at_least
    ):
        overall = "Green"
    else:
        overall = "Yellow"

    partial: list[str] = []
    if "strength" not in out:
        partial.append("Financial Strength not assessed")
        if rs.cap_yellow_if_strength_missing and overall == "Green":
            overall = "Yellow"
    return {"pillars": out, "overall": overall, "partial": partial}


def resolve_user_vintage(statement_status: str | None, spec: RatingSpec) -> tuple[float, str]:
    """Map user statement_status string to vintage confidence score (ADR 0002 #3)."""
    normalized_input = "audited" if statement_status is None else statement_status.strip().lower()
    spec_key = _USER_STATUS_ALIASES.get(normalized_input)
    if spec_key is None or spec_key not in spec.vintage_values:
        raise ValueError(
            f"Unknown statement_status '{statement_status}'. Expected one of: "
            f"{sorted(_USER_STATUS_ALIASES)}"
        )
    return spec.vintage_values[spec_key], normalized_input


def build_industry_benchmark(
    industry: pd.DataFrame,
    fy: int,
    company_index: pd.Index | None = None,
    spec: RatingSpec | None = None,
    dispersion_basis: BasisMode | None = None,
    data_version: str = "unknown",
    benchmark_id: str | None = None,
) -> ResolvedBenchmark:
    """Resolve an L0/L1 industry-aggregate benchmark contract for a target FY (pure)."""
    rs = _get_spec(spec)
    disp_basis: BasisMode = (
        rs.dispersion_basis if dispersion_basis is None else dispersion_basis  # type: ignore[assignment]
    )

    if company_index is not None:
        cov_reindexed = industry["count"].reindex(company_index)
        comp_basis = basis_policy(
            pd.DataFrame(index=company_index),
            cov_reindexed,
            sample_ratio_range=rs.industry_sample_ratio_range,
        )
        ind_basis = comp_basis.reindex(industry.index).fillna("closing")
    else:
        ind_basis = basis_policy(
            industry,
            industry["count"],
            sample_ratio_range=rs.industry_sample_ratio_range,
        )

    mi = compute_metrics(industry, basis=ind_basis, sample_ratio_range=rs.industry_sample_ratio_range)
    mi_hist = compute_metrics(
        industry, basis=disp_basis, sample_ratio_range=rs.industry_sample_ratio_range
    )
    audited_mask = industry["coverage_ratio"] >= rs.coverage_ratio_audited_min
    audited_idx = audited_mask[audited_mask].index

    resolved_inds: dict[str, ResolvedIndicatorBenchmark] = {}
    lookup_ids = [s.id for s in rs.indicators] + ["roa"]
    for ind_id in lookup_ids:
        val = mi.loc[fy, ind_id] if (fy in mi.index and ind_id in mi.columns) else np.nan
        hist = mi_hist.loc[audited_idx, ind_id] if ind_id in mi_hist.columns else pd.Series(dtype=float)
        n_obs = int(hist.notna().sum())
        if pd.isna(val) or n_obs < rs.min_history_years:
            continue
        sigma = robust_sigma(hist)
        if not math.isfinite(sigma):
            continue
        resolved_inds[ind_id] = ResolvedIndicatorBenchmark(
            value=float(val), sigma=float(sigma), n_obs=n_obs
        )

    em_b = _finite_or_none(float(mi.loc[fy, "em"])) if pd.notna(mi.loc[fy, "em"]) else None
    roa_b = _finite_or_none(float(mi.loc[fy, "roa"])) if pd.notna(mi.loc[fy, "roa"]) else None
    mean_sales = float(industry.loc[fy, "sales"] / industry.loc[fy, "count"])
    basis_map: dict[int, BasisMode] = {
        int(k): ("average" if v == "average" else "closing") for k, v in ind_basis.items()
    }

    return ResolvedBenchmark(
        fy=int(fy),
        benchmark_id=benchmark_id or f"l1_industry_fy{fy}_{disp_basis}",
        data_version=data_version,
        level="L0_L1",
        dispersion_source="industry_history",
        dispersion_basis=disp_basis,
        basis_by_fy=basis_map,
        coverage_ratio=float(industry.loc[fy, "coverage_ratio"]),
        status=str(industry.loc[fy, "status"]),
        mean_firm_sales=mean_sales,
        em_benchmark=em_b,
        roa_benchmark=roa_b,
        indicators=resolved_inds,
    )


def rate_company(
    company: pd.DataFrame,
    benchmark: ResolvedBenchmark | pd.DataFrame,
    fy: int,
    segment: str | None = None,
    user_statement_status: str | None = None,
    spec: RatingSpec | None = None,
    data_version: str = "unknown",
    dispersion_basis: BasisMode | None = None,
) -> dict[str, Any]:
    """Rate one company-year against a ResolvedBenchmark (or industry DataFrame convenience)."""
    rs = _get_spec(spec)
    if isinstance(benchmark, pd.DataFrame):
        bench = build_industry_benchmark(
            benchmark,
            fy,
            company_index=company.index,
            spec=rs,
            dispersion_basis=dispersion_basis,
            data_version=data_version,
        )
        cov_for_company = benchmark["count"].reindex(company.index)
        comp_basis = basis_policy(
            company, cov_for_company, sample_ratio_range=rs.industry_sample_ratio_range
        )
    else:
        bench = benchmark
        comp_basis = basis_policy(company, sample_ratio_range=rs.industry_sample_ratio_range)
        if bench.basis_by_fy:
            # Align company basis with benchmark basis where defined
            aligned = {
                int(y): bench.basis_by_fy.get(int(y), str(comp_basis.loc[y]))
                for y in company.index
            }
            comp_basis = pd.Series(aligned, dtype="object")

    mc = compute_metrics(company, basis=comp_basis, sample_ratio_range=rs.industry_sample_ratio_range)
    if fy not in mc.index:
        raise KeyError(f"Fiscal year {fy} not found in company data")

    rows: dict[str, dict[str, Any]] = {}
    notes: list[str] = []

    for ind_spec in rs.indicators:
        ind_id = ind_spec.id
        use_spec = ind_spec

        # ADR 0002 #1: double-negative / non-positive PAT CFO/PAT handling
        if ind_id == "cfo_pat" and "cfo_pat_flag" in mc.columns:
            cfo_flag = str(mc.loc[fy, "cfo_pat_flag"])
            if cfo_flag == "loss_and_cash_burn":
                b_obj = bench.indicators.get(ind_id)
                rows[ind_id] = {
                    "value": None,
                    "benchmark": _finite_or_none(b_obj.value if b_obj else None),
                    "gap": None,
                    "tau": None,
                    "colour": "Red",
                    "flag": "loss_and_cash_burn",
                    "display": "loss_and_cash_burn",
                    "probs": {"Green": 0.0, "Yellow": 0.0, "Red": 1.0},
                    "modal_prob": 1.0,
                    "dispersion_source": bench.dispersion_source,
                    "x_to_green": None,
                }
                notes.append("CFO/PAT flagged loss_and_cash_burn (PAT <= 0 and CFO < 0); rated Red")
                continue
            if cfo_flag == "not_meaningful":
                b_obj = bench.indicators.get(ind_id)
                rows[ind_id] = {
                    "value": None,
                    "benchmark": _finite_or_none(b_obj.value if b_obj else None),
                    "gap": None,
                    "tau": None,
                    "colour": "n/a",
                    "flag": "not_meaningful",
                    "display": "not_meaningful (PAT <= 0, CFO >= 0)",
                    "probs": {},
                    "modal_prob": 1.0,
                    "dispersion_source": bench.dispersion_source,
                    "x_to_green": None,
                }
                notes.append("CFO/PAT not meaningful (PAT <= 0 and CFO >= 0)")
                continue

        # ADR 0002 #2: debt-free / zero-finance-cost ICR handling (strict JSON, no inf)
        if ind_id == "icr" and "icr_flag" in mc.columns:
            icr_flag = str(mc.loc[fy, "icr_flag"])
            if icr_flag == "debt_free":
                b_obj = bench.indicators.get(ind_id)
                rows[ind_id] = {
                    "value": None,
                    "benchmark": _finite_or_none(b_obj.value if b_obj else None),
                    "gap": None,
                    "tau": None,
                    "colour": "Green",
                    "flag": "debt_free",
                    "display": "debt_free (n/m)",
                    "probs": {"Green": 1.0, "Yellow": 0.0, "Red": 0.0},
                    "modal_prob": 1.0,
                    "dispersion_source": bench.dispersion_source,
                    "x_to_green": 0.0,
                }
                notes.append("ICR: finance_cost is zero with non-negative EBIT (debt_free)")
                continue
            if icr_flag == "loss_no_interest":
                b_obj = bench.indicators.get(ind_id)
                rows[ind_id] = {
                    "value": None,
                    "benchmark": _finite_or_none(b_obj.value if b_obj else None),
                    "gap": None,
                    "tau": None,
                    "colour": "Yellow",
                    "flag": "loss_no_interest",
                    "display": "loss_no_interest (n/m)",
                    "probs": {},
                    "modal_prob": 1.0,
                    "dispersion_source": bench.dispersion_source,
                    "x_to_green": None,
                }
                notes.append("ICR: finance_cost is zero with negative EBIT (loss_no_interest)")
                continue

        # ROE negative/unstable equity fallback to ROA
        if ind_id == "roe" and mc.loc[fy, "roe_flag"] in ("not_meaningful", "unstable"):
            notes.append(f"ROE {mc.loc[fy, 'roe_flag']}: rated on ROA instead")
            use_spec = IndicatorSpec("roa", ind_spec.pillar, 1, 1.0)
            ind_id = "roa"

        x_val = mc.loc[fy, ind_id] if ind_id in mc.columns else np.nan
        b_entry = bench.indicators.get(ind_id)
        if pd.isna(x_val) or b_entry is None:
            continue
        rows[use_spec.id] = rate_indicator(
            float(x_val),
            b_entry.value,
            use_spec,
            b_entry.sigma,
            bench.coverage_ratio,
            dispersion_source=bench.dispersion_source,
            spec=rs,
        )

    # Leverage gate: high-leverage ROE cannot be Green if ROA <= industry ROA
    if "roe" in rows and rows["roe"]["colour"] == "Green":
        em_c = mc.loc[fy, "em"]
        roa_c = mc.loc[fy, "roa"]
        em_i = bench.em_benchmark
        roa_i = bench.roa_benchmark
        if (
            pd.notna(em_c)
            and em_i is not None
            and em_c > rs.leverage_gate_em_multiple * em_i
            and (
                not rs.leverage_gate_requires_roa
                or (pd.notna(roa_c) and roa_i is not None and roa_c <= roa_i)
            )
        ):
            rows["roe"]["colour"] = "Yellow"
            rows["roe"]["tag"] = "leverage-driven"

    agg = aggregate_pillars(rows, spec=rs)

    # Critical multi-indicator gates
    if float(company.loc[fy, "net_worth"]) <= 0:
        agg["pillars"]["strength"] = {
            "score": -1.0,
            "colour": "Red",
            "n": 0,
            "gated": True,
            "forced": "negative_equity",
        }
        agg["partial"] = [msg for msg in agg["partial"] if "Strength" not in msg]
        if len(agg["pillars"]) >= rs.insufficient_if_pillars_below:
            agg["overall"] = "Red"

    if (
        "cfo" in company.columns
        and (fy - 1) in company.index
        and pd.notna(company.loc[fy, "cfo"])
        and pd.notna(company.loc[fy - 1, "cfo"])
        and float(company.loc[fy, "cfo"]) < 0
        and float(company.loc[fy - 1, "cfo"]) < 0
    ):
        downgraded_pillars: list[str] = []
        for pl in ("strength", "efficiency"):
            if pl in agg["pillars"] and agg["pillars"][pl]["colour"] == "Green":
                agg["pillars"][pl].update(colour="Yellow", gated=True, forced="negative_cfo_two_years")
                downgraded_pillars.append(pl)
        if downgraded_pillars:
            notes.append(
                f"negative_cfo_two_years: two consecutive years of negative CFO (FY{fy - 1}–FY{fy}); "
                f"capped {', '.join(downgraded_pillars)} at Yellow"
            )
        else:
            notes.append(
                f"negative_cfo_two_years: two consecutive years of negative CFO (FY{fy - 1}–FY{fy}); "
                "max-Yellow cap active on Strength & Efficiency (already Yellow/Red)"
            )

    # Confidence (6 components)
    n_coloured_specs = sum(1 for s in rs.indicators if s.direction != 0)
    n_pillar_specs = len({s.pillar for s in rs.indicators if s.direction != 0})
    n_rated = sum(1 for r in rows.values() if r["colour"] != "n/a")

    bench_vintage = (
        rs.vintage_values["audited"]
        if bench.status == "audited"
        else rs.vintage_values.get(bench.status, rs.vintage_values["provisional"])
    )
    inferred_user_status = user_statement_status
    if inferred_user_status is None and "statement_status" in company.columns:
        raw_st = company.loc[fy, "statement_status"]
        if pd.notna(raw_st):
            inferred_user_status = str(raw_st)
    user_vintage, user_status_norm = resolve_user_vintage(inferred_user_status, rs)
    effective_vintage = min(bench_vintage, user_vintage)

    disp_score = rs.dispersion_source_values.get(bench.dispersion_source, 0.6)
    comps: dict[str, float] = {
        "data_completeness": 0.5 * len(agg["pillars"]) / n_pillar_specs
        + 0.5 * n_rated / n_coloured_specs,
        "benchmark_coverage": bench.coverage_ratio,
        "vintage": effective_vintage,
        "dispersion_source": disp_score,
        "comparability": comparability(
            float(company.loc[fy, "sales"]), bench.mean_firm_sales, segment, spec=rs
        ),
        "robustness": float(np.mean([r["modal_prob"] for r in rows.values()])) if rows else 0.0,
    }
    conf, label = confidence(comps, spec=rs)
    if label == "Insufficient evidence":
        agg["overall"] = "Insufficient evidence"

    return {
        "fy": int(fy),
        "basis": str(mc.loc[fy, "basis"]),
        "indicators": rows,
        **agg,
        "confidence": conf,
        "confidence_label": label,
        "confidence_components": comps,
        "vintage_detail": {
            "benchmark": bench_vintage,
            "benchmark_status": bench.status,
            "user": user_vintage,
            "user_status": user_status_norm,
        },
        "notes": notes,
        "method_version": rs.method_version,
        "spec_hash": rs.spec_hash,
        "engine_version": ENGINE_VERSION,
        "data_version": bench.data_version,
        "benchmark_id": bench.benchmark_id,
        "dispersion_source": bench.dispersion_source,
        "dispersion_basis": bench.dispersion_basis,
    }
