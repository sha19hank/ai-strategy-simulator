"""Rule-based template insight objects (no LLM, pure)."""
from __future__ import annotations

from typing import Any

from .canonical import Insight


def generate_insights(rating: dict[str, Any]) -> list[Insight]:
    """Emit structured, deterministic, template-rendered insights from a rating dict."""
    insights: list[Insight] = []
    overall = rating["overall"]
    fy = rating["fy"]
    conf_label = rating["confidence_label"]

    if overall == "Insufficient evidence":
        insights.append(
            Insight(
                code="INSUFFICIENT_EVIDENCE",
                severity="critical",
                title=f"FY{fy} rating withheld",
                body=(
                    "The overall benchmark signal is withheld because minimum evidence or "
                    "benchmark coverage requirements were not met."
                ),
                metadata={"confidence_label": conf_label},
            )
        )
        return insights

    insights.append(
        Insight(
            code="OVERALL_SIGNAL",
            severity="critical" if overall == "Red" else ("attention" if overall == "Yellow" else "info"),
            title=f"FY{fy} overall benchmark signal: {overall}",
            body=(
                f"Overall signal is {overall} with {conf_label} confidence "
                f"({rating['confidence']:.2f}). This is a benchmark signal, not credit advice."
            ),
            metadata={"overall": overall, "confidence": rating["confidence"]},
        )
    )

    for note_msg in rating.get("partial", []):
        insights.append(
            Insight(
                code="PARTIAL_ASSESSMENT",
                severity="attention",
                title="Partial pillar coverage",
                body=f"{note_msg}. Overall signal is capped at Yellow when Financial Strength is missing.",
            )
        )

    indicators: dict[str, dict[str, Any]] = rating.get("indicators", {})
    if indicators.get("roe", {}).get("tag") == "leverage-driven":
        insights.append(
            Insight(
                code="LEVERAGE_GATE",
                severity="attention",
                title="ROE capped at Yellow (leverage-driven)",
                body=(
                    "ROE exceeded the Green band, but equity multiplier exceeds 1.5x the "
                    "industry benchmark while ROA does not beat the industry."
                ),
                related_metrics=("roe", "roa", "em"),
            )
        )

    if indicators.get("cfo_pat", {}).get("flag") == "loss_and_cash_burn":
        insights.append(
            Insight(
                code="LOSS_AND_CASH_BURN",
                severity="critical",
                title="Loss-making with negative operating cash flow",
                body=(
                    "Both PAT and operating cash flow are negative; CFO/PAT is flagged "
                    "loss_and_cash_burn rather than treated as a positive ratio."
                ),
                related_metrics=("cfo_pat",),
            )
        )

    if indicators.get("icr", {}).get("flag") == "debt_free":
        insights.append(
            Insight(
                code="DEBT_FREE_ICR",
                severity="info",
                title="No interest expense reported (debt-free)",
                body="Finance cost is zero with non-negative EBIT; ICR is displayed as debt_free (n/m).",
                related_metrics=("icr",),
            )
        )

    for ind_id, row in indicators.items():
        if row.get("critical_breach"):
            insights.append(
                Insight(
                    code=f"CRITICAL_BREACH_{ind_id.upper()}",
                    severity="critical",
                    title=f"Critical floor breached: {ind_id}",
                    body=f"{ind_id} fell below its absolute safety floor; its pillar is capped at Yellow.",
                    related_metrics=(ind_id,),
                    metadata={"value": row.get("value")},
                )
            )

    saw_two_yr_cfo = False
    for pillar_name, p_info in rating.get("pillars", {}).items():
        if p_info.get("forced") == "negative_cfo_two_years":
            saw_two_yr_cfo = True
            insights.append(
                Insight(
                    code="NEGATIVE_CFO_TWO_YEARS",
                    severity="attention",
                    title=f"{pillar_name.title()} capped after two years of negative CFO",
                    body="Two consecutive years of negative operating cash flow cap this pillar at Yellow.",
                    related_metrics=("cfo_pat",),
                )
            )
        elif p_info.get("forced") == "negative_equity":
            insights.append(
                Insight(
                    code="NEGATIVE_EQUITY",
                    severity="critical",
                    title="Negative equity safety gate triggered",
                    body="Non-positive net worth forces Financial Strength and Overall signals to Red.",
                    related_metrics=("roe", "roa", "de"),
                )
            )

    if not saw_two_yr_cfo:
        cfo_note = next(
            (n for n in rating.get("notes", []) if str(n).startswith("negative_cfo_two_years:")),
            None,
        )
        if cfo_note:
            insights.append(
                Insight(
                    code="NEGATIVE_CFO_TWO_YEARS",
                    severity="attention",
                    title="Two consecutive years of negative CFO (cap active)",
                    body=(
                        "Strength and Efficiency are capped at Yellow whenever operating cash flow "
                        "is negative for two consecutive years. Both were already Yellow/Red, so no "
                        "further downgrade was needed."
                    ),
                    related_metrics=("cfo_pat",),
                )
            )

    return insights
