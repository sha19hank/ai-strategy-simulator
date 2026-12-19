"""Continuity report comparing company ratings across two benchmark levels (e.g. L1 -> L2)."""
from __future__ import annotations

from typing import Any

import pandas as pd

from version2.engine import RatingSpec, ResolvedBenchmark, load_rating_spec, rate_company


def continuity_report(
    companies: dict[str, pd.DataFrame],
    fy: int,
    bench_before: ResolvedBenchmark,
    bench_after: ResolvedBenchmark,
    segment: str | None = None,
    spec: RatingSpec | None = None,
) -> dict[str, Any]:
    """Compare company ratings under `bench_before` vs `bench_after` and summarize flips."""
    rs = spec or load_rating_spec()
    overall_flips: list[dict[str, str]] = []
    indicator_flips: list[dict[str, str]] = []
    conf_deltas: list[float] = []

    for name, df in sorted(companies.items()):
        r_before = rate_company(df, bench_before, fy, segment=segment, spec=rs)
        r_after = rate_company(df, bench_after, fy, segment=segment, spec=rs)
        conf_deltas.append(float(r_after["confidence"]) - float(r_before["confidence"]))

        if r_before["overall"] != r_after["overall"]:
            overall_flips.append(
                {
                    "company": name,
                    "from": str(r_before["overall"]),
                    "to": str(r_after["overall"]),
                }
            )

        common_inds = sorted(set(r_before["indicators"]) & set(r_after["indicators"]))
        for ind_id in common_inds:
            c0 = str(r_before["indicators"][ind_id]["colour"])
            c1 = str(r_after["indicators"][ind_id]["colour"])
            if c0 != c1:
                indicator_flips.append(
                    {"company": name, "indicator": ind_id, "from": c0, "to": c1}
                )

    return {
        "fy": int(fy),
        "n_companies": len(companies),
        "benchmark_before": bench_before.benchmark_id,
        "benchmark_after": bench_after.benchmark_id,
        "level_before": bench_before.level,
        "level_after": bench_after.level,
        "overall_flip_count": len(overall_flips),
        "indicator_flip_count": len(indicator_flips),
        "mean_confidence_delta": float(sum(conf_deltas) / len(conf_deltas)) if conf_deltas else 0.0,
        "overall_flips": overall_flips,
        "indicator_flips": indicator_flips,
    }
