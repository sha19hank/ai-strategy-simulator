"""All 15 reference_kit golden tests run directly against version2.engine."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2 import engine as E  # noqa: E402

KIT_DIR = Path(__file__).resolve().parents[2] / "reference_kit"
IND = pd.read_csv(KIT_DIR / "industry_inputs.csv", index_col="fy")
PUB = pd.read_csv(KIT_DIR / "cmie_published_reference.csv", index_col="fy")
DEMO = E.to_rs_million(
    pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv").set_index("fy"), "inr_million"
)


def test_roe_identity_exact() -> None:
    assert E.roe_identity_error(E.compute_metrics(IND, "closing")) < 1e-9
    assert E.roe_identity_error(E.compute_metrics(DEMO, "auto")) < 1e-9


def test_matches_cmie_published_roe_when_samples_comparable() -> None:
    m = E.compute_metrics(IND, "auto", IND["count"])
    for fy in range(2018, 2026):
        assert abs(m.loc[fy, "roe"] - PUB.loc[fy, "cmie_roe"]) < 0.11, fy
    assert m.loc[2026, "basis"] == "closing"


def test_fy2026_average_basis_trap() -> None:
    naive = E.compute_metrics(IND, "average")
    assert naive.loc[2026, "roe"] < 9.5
    assert E.compute_metrics(IND, "auto", IND["count"]).loc[2026, "roe"] > 11.5


def test_lmdi_sums_and_matches_blueprint() -> None:
    m = E.compute_metrics(IND, "closing")
    r = E.lmdi(m.loc[2017], m.loc[2025])
    assert abs(r["at"] + r["pm"] + r["em"] - r["total"]) < 1e-9
    assert abs(r["total"] - 3.21) < 0.01
    assert abs(r["pm"] - 5.74) < 0.01
    assert abs(r["em"] + 2.22) < 0.01


def test_two_level_attribution_sums_to_company_change() -> None:
    mc = E.compute_metrics(DEMO, "closing")
    mi = E.compute_metrics(IND, "closing")
    t = E.two_level_attribution(mc, mi, 2021, 2025)
    assert abs(t.loc["sum", "total_pp"] - (mc.loc[2025, "roe"] - mc.loc[2021, "roe"])) < 1e-9
    assert (
        abs(t.loc["sum", "industry_pp"] + t.loc["sum", "specific_pp"] - t.loc["sum", "total_pp"])
        < 1e-9
    )


def test_unit_conversion_and_validation() -> None:
    crore = pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv").set_index("fy")
    for c in E.MONEY_FIELDS:
        if c in crore:
            crore[c] = crore[c] / 10.0
    back = E.to_rs_million(crore, "inr_crore")
    assert np.allclose(back["sales"], DEMO["sales"])

    bad = DEMO.copy()
    bad.loc[2023, "sales"] *= 1000
    assert any(i.code == "UNIT_JUMP" for i in E.validate_upload(bad))

    bad2 = DEMO.copy()
    bad2.loc[2024, "net_worth"] = bad2.loc[2024, "total_assets"] * 2
    assert any(i.code == "NW_GT_ASSETS" for i in E.validate_upload(bad2))


def test_negative_equity_falls_back_to_roa() -> None:
    c = DEMO.copy()
    c.loc[2025, "net_worth"] = -100.0
    r = E.rate_company(c, IND, 2025)
    assert "roa" in r["indicators"] and "roe" not in r["indicators"]


def test_rating_is_deterministic_and_versioned() -> None:
    spec = E.load_rating_spec()
    a = E.rate_company(DEMO, IND, 2025, spec=spec)
    b = E.rate_company(DEMO, IND, 2025, spec=spec)
    assert a["overall"] == b["overall"]
    assert a["method_version"] == spec.method_version
    assert a["spec_hash"] == spec.spec_hash


def test_industry_sales_growth_uses_like_for_like_not_level_change() -> None:
    m = E.compute_metrics(IND, "auto", IND["count"])
    assert abs(m.loc[2026, "sales_growth"] - 2.73) < 0.01


def test_tier0_only_is_rateable_but_capped_and_labelled_partial() -> None:
    t0 = DEMO[["sales", "pat", "total_assets", "net_worth"]].loc[2023:2025]
    r = E.rate_company(t0, IND, 2025)
    assert r["overall"] in ("Yellow", "Red")
    assert r["partial"] == ["Financial Strength not assessed"]
    assert r["confidence_label"] in ("Low", "Medium")


def test_single_year_is_insufficient() -> None:
    r = E.rate_company(DEMO[["sales", "pat", "total_assets", "net_worth"]].loc[2025:2025], IND, 2025)
    assert r["overall"] == "Insufficient evidence"


def test_fy2026_benchmark_is_withheld() -> None:
    c2 = DEMO.copy()
    c2.index = c2.index + 1
    assert E.rate_company(c2, IND, 2026)["overall"] == "Insufficient evidence"


def test_negative_equity_forces_strength_red_and_overall_red() -> None:
    c = DEMO.copy()
    c.loc[2025, "net_worth"] = -100.0
    r = E.rate_company(c, IND, 2025)
    assert r["pillars"]["strength"]["colour"] == "Red"
    assert r["overall"] == "Red"


def test_two_years_negative_cfo_caps_green_pillars() -> None:
    c = DEMO.copy()
    c.loc[2024, "cfo"] = -50.0
    c.loc[2025, "cfo"] = -80.0
    r = E.rate_company(c, IND, 2025)
    assert r["pillars"]["efficiency"]["colour"] != "Green"


def test_advisor_tiers() -> None:
    t0 = {"sales", "pat", "total_assets", "net_worth"}
    a0 = E.advise(t0, 3)
    assert set(a0["pillars_rateable"]) == {"profitability", "growth", "efficiency"}
    assert a0["overall_rateable"]
    assert a0["next_best_fields"][0] in ("pbt", "finance_cost")

    a1 = E.advise(t0 | set(E.TIERS["T1"]), 3)
    assert "strength" in a1["pillars_rateable"]
    assert a1["indicators"]["five_factor_dupont"]["unlocked"]
    assert not E.advise(t0, 1)["indicators"]["sales_growth"]["unlocked"]


def test_exact_parity_with_reference_kit_demopharma_fy2025() -> None:
    """Ensure version2.engine matches reference_kit DemoPharma FY2025 values."""
    if str(KIT_DIR) not in sys.path:
        sys.path.insert(0, str(KIT_DIR))
    import reference_engine as REF  # type: ignore[import-not-found]

    ref_res = REF.rate_company(DEMO, IND, 2025, segment="api")
    new_res = E.rate_company(DEMO, IND, 2025, segment="api")

    assert new_res["overall"] == ref_res["overall"]
    assert new_res["basis"] == ref_res["basis"]
    assert abs(new_res["confidence"] - ref_res["confidence"]) < 1e-9
    for ind_id, ref_row in ref_res["indicators"].items():
        new_row = new_res["indicators"][ind_id]
        assert new_row["colour"] == ref_row["colour"], ind_id
        assert abs(new_row["tau"] - ref_row["tau"]) < 1e-9, ind_id
        assert abs(new_row["gap"] - ref_row["gap"]) < 1e-9, ind_id
