"""Evidence-unlock advisor for the Data Lab (pure, YAML-spec driven)."""
from __future__ import annotations

from typing import Any

from .spec import RatingSpec, load_rating_spec

UNLOCK: dict[str, tuple[tuple[str, ...], int]] = {
    "roe": (("pat", "net_worth"), 1),
    "pm": (("pat", "sales"), 1),
    "at": (("sales", "total_assets"), 1),
    "sales_growth": (("sales",), 2),
    "op_margin": (("pbt", "finance_cost", "depreciation", "other_income"), 1),
    "de": (("total_borrowings", "net_worth"), 1),
    "icr": (("pbt", "finance_cost"), 1),
    "current_ratio": (("current_assets", "current_liabilities"), 1),
    "cfo_pat": (("cfo", "pat"), 1),
    "inv_days": (("inventories", "sales"), 1),
    "rec_days": (("trade_receivables", "sales"), 1),
    "rd_sales": (("rd_expense", "sales"), 1),
    "five_factor_dupont": (
        ("pbt", "finance_cost", "pat", "sales", "total_assets", "net_worth"),
        1,
    ),
    "two_level_attribution": (("pat", "sales", "total_assets", "net_worth"), 2),
}


def advise(
    have_fields: set[str],
    n_years: int,
    spec: RatingSpec | None = None,
) -> dict[str, Any]:
    """Return unlocked indicators/pillars, estimated completeness, and highest-value next fields."""
    rs = spec if spec is not None else load_rating_spec()
    ind_map = rs.indicator_map()

    status: dict[str, dict[str, Any]] = {}
    for ind_id, (req_fields, min_years) in UNLOCK.items():
        missing = [f for f in req_fields if f not in have_fields]
        unlocked = not missing and n_years >= min_years
        status[ind_id] = {
            "unlocked": unlocked,
            "missing_fields": missing,
            "needs_years": max(0, min_years - n_years),
        }

    pillars = sorted(
        {
            ind_map[ind_id].pillar
            for ind_id, info in status.items()
            if info["unlocked"] and ind_id in ind_map and ind_map[ind_id].direction != 0
        }
    )

    gain: dict[str, float] = {}
    for info in status.values():
        if not info["unlocked"] and info["needs_years"] == 0:
            missing_list: list[str] = info["missing_fields"]
            for field_name in missing_list:
                gain[field_name] = gain.get(field_name, 0.0) + 1.0 / len(missing_list)
    ranked = sorted(gain.items(), key=lambda kv: (-kv[1], kv[0]))

    n_coloured = sum(1 for ind in rs.indicators if ind.direction != 0)
    n_unlocked_coloured = sum(
        1
        for ind_id, info in status.items()
        if info["unlocked"] and ind_id in ind_map and ind_map[ind_id].direction != 0
    )
    n_pillars = len({ind.pillar for ind in rs.indicators if ind.direction != 0})
    est_completeness = 0.5 * len(pillars) / n_pillars + 0.5 * n_unlocked_coloured / n_coloured

    return {
        "indicators": status,
        "pillars_rateable": pillars,
        "estimated_completeness": est_completeness,
        "overall_rateable": len(pillars) >= rs.insufficient_if_pillars_below,
        "next_best_fields": [name for name, _ in ranked[:5]],
    }
