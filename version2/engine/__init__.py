"""Pure financial rating & attribution engine for Version 2 (Phase 2)."""
from __future__ import annotations

from .advisor import UNLOCK, advise
from .attribution import lmdi, log_mean, relative_dupont, two_level_attribution
from .basis import average_series, basis_policy
from .canonical import (
    ENGINE_VERSION,
    MONEY_FIELDS,
    TIERS,
    Insight,
    Issue,
    Provenance,
    ResolvedBenchmark,
    ResolvedIndicatorBenchmark,
)
from .insights import generate_insights
from .metrics import (
    bounded_hhi,
    compute_metrics,
    roe_identity_error,
    roic_eva_range,
    share_vs_growth_delta,
)
from .rating import (
    aggregate_pillars,
    build_industry_benchmark,
    classify,
    comparability,
    confidence,
    rate_company,
    rate_indicator,
    robust_sigma,
)
from .spec import (
    IndicatorSpec,
    RatingSpec,
    compute_spec_hash,
    load_rating_spec,
    load_yaml_spec,
    parse_rating_spec,
)
from .units import UNIT_TO_RS_MN, convert_amount, to_rs_million
from .validate import validate_upload

__all__ = [
    "ENGINE_VERSION",
    "MONEY_FIELDS",
    "TIERS",
    "UNIT_TO_RS_MN",
    "UNLOCK",
    "IndicatorSpec",
    "Insight",
    "Issue",
    "Provenance",
    "RatingSpec",
    "ResolvedBenchmark",
    "ResolvedIndicatorBenchmark",
    "advise",
    "aggregate_pillars",
    "average_series",
    "basis_policy",
    "bounded_hhi",
    "build_industry_benchmark",
    "classify",
    "comparability",
    "compute_metrics",
    "compute_spec_hash",
    "confidence",
    "convert_amount",
    "generate_insights",
    "lmdi",
    "load_rating_spec",
    "load_yaml_spec",
    "log_mean",
    "parse_rating_spec",
    "rate_company",
    "rate_indicator",
    "relative_dupont",
    "robust_sigma",
    "roe_identity_error",
    "roic_eva_range",
    "share_vs_growth_delta",
    "to_rs_million",
    "two_level_attribution",
    "validate_upload",
]
