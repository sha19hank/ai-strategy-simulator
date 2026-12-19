"""YAML specification loader and canonical SHA-256 spec_hash (ADR 0002 #4)."""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml  # type: ignore[import-untyped]

DEFAULT_SPEC_PATH = Path(__file__).resolve().parent.parent / "specs" / "rating_spec_0.2.0.yaml"


@dataclass(frozen=True)
class IndicatorSpec:
    """Rating specification for a single indicator."""

    id: str
    pillar: str
    direction: int  # +1 higher better, -1 lower better, 0 context only
    floor: float
    critical_floor: float | None = None


@dataclass(frozen=True)
class RatingSpec:
    """Typed, immutable rating specification parsed from YAML."""

    method_version: str
    spec_hash: str
    kappa_history: float
    kappa_peer: float
    rel_floor: float
    min_history_years: int
    min_peers: int
    coverage_heuristic_lambda: float
    mc_draws: int
    mc_seed: int
    mc_kappa_range: tuple[float, float]
    pillar_green_above: float
    pillar_red_below: float
    leverage_gate_em_multiple: float
    leverage_gate_requires_roa: bool
    insufficient_if_pillars_below: int
    red_if_strength_red: bool
    red_if_red_pillars_at_least: int
    green_requires_green_pillars_at_least: int
    cap_yellow_if_strength_missing: bool
    confidence_high: float
    confidence_medium: float
    confidence_hard_floor: float
    vintage_values: dict[str, float]
    dispersion_source_values: dict[str, float]
    fit_size_orders_to_zero: float
    fit_size_weight: float
    fit_segment_undeclared: float
    fit_segment_mixed_or_domestic: float
    fit_segment_other_declared: float
    industry_sample_ratio_range: tuple[float, float]
    dispersion_basis: str
    coverage_ratio_audited_min: float
    provisional_never_used_for_rating: bool
    indicators: tuple[IndicatorSpec, ...]

    def indicator_map(self) -> dict[str, IndicatorSpec]:
        """Return id -> IndicatorSpec lookup dict."""
        return {ind.id: ind for ind in self.indicators}


def compute_spec_hash(raw_spec: dict[str, Any]) -> str:
    """Deterministic SHA-256 hex digest of a parsed YAML spec dict (pure)."""
    canonical = json.dumps(raw_spec, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def parse_rating_spec(raw: dict[str, Any]) -> RatingSpec:
    """Parse and validate a raw rating spec mapping into an immutable RatingSpec (pure)."""
    kappa = raw["kappa"]
    mc = raw["monte_carlo"]
    pth = raw["pillar_thresholds"]
    lg = raw["leverage_gate"]
    ov = raw["overall_rules"]
    conf = raw["confidence"]
    fit = conf["reference_class_fit"]
    seg = fit["segment"]
    bp = raw["basis_policy"]
    bsr = raw["benchmark_status_rules"]

    indicators = tuple(
        IndicatorSpec(
            id=str(item["id"]),
            pillar=str(item["pillar"]),
            direction=int(item["direction"]),
            floor=float(item["floor"]),
            critical_floor=(
                float(item["critical_floor"]) if item.get("critical_floor") is not None else None
            ),
        )
        for item in raw["indicators"]
    )
    sample_range = bp["industry_sample_ratio_range"]
    mc_range = mc["kappa_multiplier_range"]
    dispersion_basis = str(bp.get("dispersion_basis", "closing"))
    if dispersion_basis not in ("closing", "average"):
        raise ValueError(f"Unsupported dispersion_basis: {dispersion_basis!r}")

    return RatingSpec(
        method_version=str(raw["method_version"]),
        spec_hash=compute_spec_hash(raw),
        kappa_history=float(kappa["industry_history"]),
        kappa_peer=float(kappa["peer_pool"]),
        rel_floor=float(raw["rel_floor"]),
        min_history_years=int(raw["min_history_years"]),
        min_peers=int(raw["min_peers"]),
        coverage_heuristic_lambda=float(raw["coverage_heuristic_lambda"]),
        mc_draws=int(mc["draws"]),
        mc_seed=int(mc["seed"]),
        mc_kappa_range=(float(mc_range[0]), float(mc_range[1])),
        pillar_green_above=float(pth["green_above"]),
        pillar_red_below=float(pth["red_below"]),
        leverage_gate_em_multiple=float(lg["em_multiple_of_industry"]),
        leverage_gate_requires_roa=bool(lg["requires_roa_not_above_industry"]),
        insufficient_if_pillars_below=int(ov["insufficient_if_pillars_below"]),
        red_if_strength_red=bool(ov["red_if_strength_red"]),
        red_if_red_pillars_at_least=int(ov["red_if_red_pillars_at_least"]),
        green_requires_green_pillars_at_least=int(ov["green_requires_green_pillars_at_least"]),
        cap_yellow_if_strength_missing=bool(ov["cap_yellow_if_strength_missing"]),
        confidence_high=float(conf["labels"]["high"]),
        confidence_medium=float(conf["labels"]["medium"]),
        confidence_hard_floor=float(conf["hard_floor_per_component"]),
        vintage_values={str(k): float(v) for k, v in conf["vintage_values"].items()},
        dispersion_source_values={
            str(k): float(v) for k, v in conf["dispersion_source_values"].items()
        },
        fit_size_orders_to_zero=float(fit["size_orders_of_magnitude_to_zero"]),
        fit_size_weight=float(fit["size_weight"]),
        fit_segment_undeclared=float(seg["undeclared"]),
        fit_segment_mixed_or_domestic=float(seg["mixed_or_domestic"]),
        fit_segment_other_declared=float(seg["other_declared"]),
        industry_sample_ratio_range=(float(sample_range[0]), float(sample_range[1])),
        dispersion_basis=dispersion_basis,
        coverage_ratio_audited_min=float(bsr["coverage_ratio_audited_min"]),
        provisional_never_used_for_rating=bool(bsr["provisional_never_used_for_rating"]),
        indicators=indicators,
    )


def load_yaml_spec(path: Path | str) -> tuple[dict[str, Any], str]:
    """Load any YAML spec file and return (parsed_dict, sha256_hash)."""
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError(f"Spec file must contain a YAML mapping: {path}")
    return raw, compute_spec_hash(raw)


def load_rating_spec(path: Path | str | None = None) -> RatingSpec:
    """Load the versioned rating spec YAML (defaults to specs/rating_spec_0.2.0.yaml)."""
    target = Path(path) if path is not None else DEFAULT_SPEC_PATH
    raw, _ = load_yaml_spec(target)
    return parse_rating_spec(raw)
