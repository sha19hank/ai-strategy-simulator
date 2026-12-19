"""Golden tests. Run: python -m pytest -q   (from the kit directory)"""
import math, pandas as pd, numpy as np, reference_engine as E

ind = pd.read_csv("industry_inputs.csv", index_col="fy")
pub = pd.read_csv("cmie_published_reference.csv", index_col="fy")
demo = E.to_rs_million(pd.read_csv("sample_company_DemoPharma.csv").set_index("fy"), "inr_million")


def test_roe_identity_exact():
    assert E.roe_identity_error(E.compute_metrics(ind, "closing")) < 1e-9
    assert E.roe_identity_error(E.compute_metrics(demo, "auto")) < 1e-9


def test_matches_cmie_published_roe_when_samples_comparable():
    m = E.compute_metrics(ind, "auto", ind["count"])
    for fy in range(2018, 2026):
        assert abs(m.loc[fy, "roe"] - pub.loc[fy, "cmie_roe"]) < 0.11, fy
    assert m.loc[2026, "basis"] == "closing"          # FY2026 coverage break must force closing basis


def test_fy2026_average_basis_trap():
    naive = E.compute_metrics(ind, "average")
    assert naive.loc[2026, "roe"] < 9.5               # the 9.15% distortion (126 vs 537 firms)
    assert E.compute_metrics(ind, "auto", ind["count"]).loc[2026, "roe"] > 11.5


def test_lmdi_sums_and_matches_blueprint():
    m = E.compute_metrics(ind, "closing")
    r = E.lmdi(m.loc[2017], m.loc[2025])
    assert abs(r["at"] + r["pm"] + r["em"] - r["total"]) < 1e-9
    assert abs(r["total"] - 3.21) < 0.01 and abs(r["pm"] - 5.74) < 0.01 and abs(r["em"] + 2.22) < 0.01


def test_two_level_attribution_sums_to_company_change():
    mc, mi = E.compute_metrics(demo, "closing"), E.compute_metrics(ind, "closing")
    t = E.two_level_attribution(mc, mi, 2021, 2025)
    assert abs(t.loc["sum", "total_pp"] - (mc.loc[2025, "roe"] - mc.loc[2021, "roe"])) < 1e-9
    assert abs(t.loc["sum", "industry_pp"] + t.loc["sum", "specific_pp"] - t.loc["sum", "total_pp"]) < 1e-9


def test_unit_conversion_and_validation():
    crore = pd.read_csv("sample_company_DemoPharma.csv").set_index("fy")
    for c in E.MONEY_FIELDS:
        if c in crore: crore[c] = crore[c] / 10.0     # same company expressed in crore
    back = E.to_rs_million(crore, "inr_crore")
    assert np.allclose(back["sales"], demo["sales"])
    bad = demo.copy(); bad.loc[2023, "sales"] *= 1000
    assert any(i.code == "UNIT_JUMP" for i in E.validate_upload(bad))
    bad2 = demo.copy(); bad2.loc[2024, "net_worth"] = bad2.loc[2024, "total_assets"] * 2
    assert any(i.code == "NW_GT_ASSETS" for i in E.validate_upload(bad2))


def test_negative_equity_falls_back_to_roa():
    c = demo.copy(); c.loc[2025, "net_worth"] = -100.0
    r = E.rate_company(c, ind, 2025)
    assert "roa" in r["indicators"] and "roe" not in r["indicators"]


def test_rating_is_deterministic_and_versioned():
    a, b = E.rate_company(demo, ind, 2025), E.rate_company(demo, ind, 2025)
    assert a["overall"] == b["overall"] and a["method_version"] == E.METHOD_VERSION


def test_industry_sales_growth_uses_like_for_like_not_level_change():
    m = E.compute_metrics(ind, "auto", ind["count"])
    assert abs(m.loc[2026, "sales_growth"] - 2.73) < 0.01       # NOT -45.8 (126 vs 537 firms)


def test_tier0_only_is_rateable_but_capped_and_labelled_partial():
    t0 = demo[["sales", "pat", "total_assets", "net_worth"]].loc[2023:2025]
    r = E.rate_company(t0, ind, 2025)
    assert r["overall"] in ("Yellow", "Red")                       # never Green without Financial Strength
    assert r["partial"] == ["Financial Strength not assessed"]
    assert r["confidence_label"] in ("Low", "Medium")


def test_single_year_is_insufficient():
    r = E.rate_company(demo[["sales", "pat", "total_assets", "net_worth"]].loc[2025:2025], ind, 2025)
    assert r["overall"] == "Insufficient evidence"                 # <3 pillars rateable


def test_fy2026_benchmark_is_withheld():
    c2 = demo.copy(); c2.index = c2.index + 1
    assert E.rate_company(c2, ind, 2026)["overall"] == "Insufficient evidence"


def test_negative_equity_forces_strength_red_and_overall_red():
    c = demo.copy(); c.loc[2025, "net_worth"] = -100.0
    r = E.rate_company(c, ind, 2025)
    assert r["pillars"]["strength"]["colour"] == "Red" and r["overall"] == "Red"


def test_two_years_negative_cfo_caps_green_pillars():
    c = demo.copy(); c.loc[2024, "cfo"] = -50.0; c.loc[2025, "cfo"] = -80.0
    r = E.rate_company(c, ind, 2025)
    assert r["pillars"]["efficiency"]["colour"] != "Green"


def test_advisor_tiers():
    t0 = {"sales", "pat", "total_assets", "net_worth"}
    a0 = E.advise(t0, 3)
    assert set(a0["pillars_rateable"]) == {"profitability", "growth", "efficiency"} and a0["overall_rateable"]
    assert a0["next_best_fields"][0] in ("pbt", "finance_cost")        # highest unlock value after Tier 0
    a1 = E.advise(t0 | set(E.TIERS["T1"]), 3)
    assert "strength" in a1["pillars_rateable"] and a1["indicators"]["five_factor_dupont"]["unlocked"]
    assert not E.advise(t0, 1)["indicators"]["sales_growth"]["unlocked"]
