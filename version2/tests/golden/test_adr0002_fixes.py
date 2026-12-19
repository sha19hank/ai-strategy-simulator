"""Regression tests for all 7 ADR 0002 fixes, specs, insights, HHI, EVA, and validation."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd
import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2 import engine as E  # noqa: E402

V2_DIR = Path(__file__).resolve().parents[2]
KIT_DIR = V2_DIR / "reference_kit"
SPECS_DIR = V2_DIR / "specs"
IND = pd.read_csv(KIT_DIR / "industry_inputs.csv", index_col="fy")
DEMO = E.to_rs_million(
    pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv").set_index("fy"), "inr_million"
)


# ------------------------------------------------------------------ ADR 0002 #1
def test_adr0002_fix1_double_negative_cfo_pat_never_green() -> None:
    c = DEMO.copy()
    c.loc[2025, "pat"] = -50.0
    c.loc[2025, "cfo"] = -100.0
    m = E.compute_metrics(c, "auto")
    assert m.loc[2025, "cfo_pat_flag"] == "loss_and_cash_burn"
    assert pd.isna(m.loc[2025, "cfo_pat"])

    res = E.rate_company(c, IND, 2025)
    cfo_row = res["indicators"]["cfo_pat"]
    assert cfo_row["colour"] == "Red"
    assert cfo_row["flag"] == "loss_and_cash_burn"
    assert cfo_row["value"] is None
    json.dumps(res, allow_nan=False)

    # Loss-making with positive CFO => not_meaningful (n/a), not Green
    c2 = DEMO.copy()
    c2.loc[2025, "pat"] = -50.0
    c2.loc[2025, "cfo"] = 20.0
    res2 = E.rate_company(c2, IND, 2025)
    assert res2["indicators"]["cfo_pat"]["colour"] == "n/a"
    assert res2["indicators"]["cfo_pat"]["flag"] == "not_meaningful"
    assert any(i.code == "LOSS_AND_CASH_BURN" for i in E.generate_insights(res))


# ------------------------------------------------------------------ ADR 0002 #2
def test_adr0002_fix2_debt_free_icr_strict_json() -> None:
    c = DEMO.copy()
    c.loc[2025, "finance_cost"] = 0.0
    c.loc[2025, "pbt"] = 2000.0
    m = E.compute_metrics(c, "auto")
    assert m.loc[2025, "icr_flag"] == "debt_free"
    assert pd.isna(m.loc[2025, "icr"])

    res = E.rate_company(c, IND, 2025)
    icr_row = res["indicators"]["icr"]
    assert icr_row["flag"] == "debt_free"
    assert icr_row["colour"] == "Green"
    assert icr_row["value"] is None
    assert icr_row["display"] == "debt_free (n/m)"
    # Strict RFC-8259 JSON (raises ValueError on NaN/Infinity)
    json.dumps(res, allow_nan=False)
    assert any(i.code == "DEBT_FREE_ICR" for i in E.generate_insights(res))

    # Loss with zero finance cost => loss_no_interest
    c_loss = DEMO.copy()
    c_loss.loc[2025, "finance_cost"] = 0.0
    c_loss.loc[2025, "pbt"] = -100.0
    res_loss = E.rate_company(c_loss, IND, 2025)
    assert res_loss["indicators"]["icr"]["flag"] == "loss_no_interest"
    assert res_loss["indicators"]["icr"]["colour"] == "Yellow"
    json.dumps(res_loss, allow_nan=False)


# ------------------------------------------------------------------ ADR 0002 #3
def test_adr0002_fix3_user_statement_status_lowers_vintage() -> None:
    aud = E.rate_company(DEMO, IND, 2025, user_statement_status="audited")
    unaud = E.rate_company(DEMO, IND, 2025, user_statement_status="unaudited")
    assert aud["confidence_components"]["vintage"] == 1.0
    assert unaud["confidence_components"]["vintage"] == 0.7
    assert unaud["confidence"] < aud["confidence"]
    assert unaud["vintage_detail"]["user_status"] == "unaudited"

    # Also inferred from DataFrame column if present
    c_col = DEMO.copy()
    c_col["statement_status"] = "unaudited"
    unaud_col = E.rate_company(c_col, IND, 2025)
    assert unaud_col["confidence_components"]["vintage"] == 0.7

    with pytest.raises(ValueError, match="Unknown statement_status"):
        E.rate_company(DEMO, IND, 2025, user_statement_status="rumor")


# ------------------------------------------------------------------ ADR 0002 #4
def test_adr0002_fix4_yaml_spec_loading_and_hash() -> None:
    raw, digest = E.load_yaml_spec(SPECS_DIR / "rating_spec_0.2.0.yaml")
    spec = E.load_rating_spec()
    assert spec.spec_hash == digest
    assert len(spec.spec_hash) == 64

    # Mutating any threshold changes spec_hash deterministically
    raw_mod = dict(raw)
    raw_mod["rel_floor"] = 0.25
    spec_mod = E.parse_rating_spec(raw_mod)
    assert spec_mod.spec_hash != spec.spec_hash

    # Verify all supporting YAML specs parse cleanly
    for name in (
        "metric_registry.yaml",
        "synonyms.yaml",
        "unit_fixes.yaml",
        "peer_groups.yaml",
        "industry_packs/pharma_in.yaml",
    ):
        parsed, h = E.load_yaml_spec(SPECS_DIR / name)
        assert isinstance(parsed, dict) and len(h) == 64


# ------------------------------------------------------------------ ADR 0002 #5
def test_adr0002_fix5_decoupled_peer_pool_benchmark_activates() -> None:
    base = E.build_industry_benchmark(IND, 2025, company_index=DEMO.index, data_version="cmie-v1")
    peer_bench = base.model_copy(
        update={
            "benchmark_id": "l2_api_peers_fy2025",
            "level": "L2_peer",
            "dispersion_source": "peer_pool",
        }
    )
    r_ind = E.rate_company(DEMO, base, 2025, segment="api")
    r_peer = E.rate_company(DEMO, peer_bench, 2025, segment="api")

    assert r_ind["dispersion_source"] == "industry_history"
    assert r_peer["dispersion_source"] == "peer_pool"
    assert r_ind["confidence_components"]["dispersion_source"] == 0.6
    assert r_peer["confidence_components"]["dispersion_source"] == 1.0
    assert r_peer["benchmark_id"] == "l2_api_peers_fy2025"
    assert r_peer["data_version"] == "cmie-v1"
    # Peer pool uses kappa=0.5 & rel_floor=0 => strictly tighter tau on sigma-driven roe
    assert r_peer["indicators"]["roe"]["tau"] < r_ind["indicators"]["roe"]["tau"]


# ------------------------------------------------------------------ ADR 0002 #6
def test_adr0002_fix6_dispersion_basis_configurable_and_exposed() -> None:
    r_close = E.rate_company(DEMO, IND, 2025, dispersion_basis="closing")
    r_avg = E.rate_company(DEMO, IND, 2025, dispersion_basis="average")
    assert r_close["dispersion_basis"] == "closing"
    assert r_avg["dispersion_basis"] == "average"
    assert r_close["indicators"]["roe"]["tau"] != r_avg["indicators"]["roe"]["tau"]

    raw, _ = E.load_yaml_spec(SPECS_DIR / "rating_spec_0.2.0.yaml")
    raw["basis_policy"]["dispersion_basis"] = "invalid"
    with pytest.raises(ValueError, match="Unsupported dispersion_basis"):
        E.parse_rating_spec(raw)


# ------------------------------------------------------------------ ADR 0002 #7
def test_adr0002_fix7_comparability_docstring_references_h4() -> None:
    doc = E.comparability.__doc__ or ""
    assert "H4" in doc and "H5" not in doc
    assert E.comparability(0.0, 1000.0) == 0.0
    assert E.comparability(1000.0, 1000.0, declared_segment="mixed") == 1.0


# ------------------------------------------------------------------ Extra coverage
def test_units_refuses_usd_and_converts_scalar() -> None:
    with pytest.raises(ValueError, match="usd_million"):
        E.to_rs_million(DEMO, "usd_million")
    assert E.convert_amount(10.0, "inr_crore") == pytest.approx(100.0)
    assert E.convert_amount(10.0, "inr_lakh") == pytest.approx(1.0)


def test_validate_upload_catches_all_key_codes() -> None:
    dup = pd.concat([DEMO.loc[2024:2025], DEMO.loc[2025:2025]])
    assert any(i.code == "DUP_FY" for i in E.validate_upload(dup))

    miss = DEMO.drop(columns=["net_worth"])
    assert any(i.code == "T0_MISSING" for i in E.validate_upload(miss))

    gap = DEMO.drop(index=2023)
    assert any(i.code == "GAP" for i in E.validate_upload(gap))

    bad = DEMO.copy()
    bad.loc[2025, "sales"] = -1.0
    bad.loc[2024, "pat"] = bad.loc[2024, "sales"] * 1.5
    bad.loc[2024, "pbt"] = bad.loc[2024, "pat"] * 2.0
    bad.loc[2024, "current_assets"] = bad.loc[2024, "total_assets"] * 1.5
    codes = {i.code for i in E.validate_upload(bad)}
    assert {"NONPOS", "PAT_GT_SALES", "PBT_TAX_PAT", "CA_GT_TA"} <= codes

    tiny = DEMO.copy()
    tiny["sales"] = 0.1
    assert any(i.code == "MAGNITUDE" for i in E.validate_upload(tiny))


def test_bounded_hhi_eva_and_share_growth() -> None:
    # Empty panel
    assert E.bounded_hhi([])["hhi_upper"] == 0.0
    # Typical fragmented India Pharma-like panel
    hhi = E.bounded_hhi([2.74, 2.5, 2.1] + [0.75] * 31)
    assert 0.0 < hhi["hhi_lower"] < hhi["hhi_upper"] < 1500.0
    with pytest.raises(ValueError, match="exceed 100%"):
        E.bounded_hhi([60.0, 50.0])

    eva = E.roic_eva_range(ebit=200.0, effective_tax_rate=0.20, avg_capital_employed=1000.0)
    assert eva["roic_pct"] == pytest.approx(16.0)
    assert eva["spread_low_pct"] == pytest.approx(3.0)
    assert eva["spread_high_pct"] == pytest.approx(6.0)
    with pytest.raises(ValueError):
        E.roic_eva_range(100.0, 0.2, 0.0)

    assert E.share_vs_growth_delta(10.0, 0.12, 0.08) > 0
    with pytest.raises(ValueError):
        E.share_vs_growth_delta(10.0, 0.1, -1.0)


def test_leverage_gate_and_insights_templates() -> None:
    c = DEMO.copy()
    # Inflate equity multiplier while keeping ROA <= industry ROA and pushing ROE high
    c.loc[2025, "net_worth"] = c.loc[2025, "total_assets"] * 0.25
    c.loc[2024, "net_worth"] = c.loc[2024, "total_assets"] * 0.25
    c.loc[2025, "pat"] = c.loc[2025, "total_assets"] * 0.08
    res = E.rate_company(c, IND, 2025)
    assert res["indicators"]["roe"].get("tag") == "leverage-driven"
    assert res["indicators"]["roe"]["colour"] == "Yellow"
    codes = {ins.code for ins in E.generate_insights(res)}
    assert {"OVERALL_SIGNAL", "LEVERAGE_GATE"} <= codes


def test_attribution_helpers_and_guards() -> None:
    mc = E.compute_metrics(DEMO, "closing")
    mi = E.compute_metrics(IND, "closing")
    rel = E.relative_dupont(mc.loc[2025], mi.loc[2025])
    assert abs(rel["at"] + rel["pm"] + rel["em"] - rel["roe"]) < 1e-12
    assert E.log_mean(10.0, 10.0) == pytest.approx(10.0)
    # Near-equal large floats where abs(a-b) >= 1e-12 but log(a) == log(b) in float64
    assert E.log_mean(12307.186733651566, 12307.186733651568) == pytest.approx(
        12307.186733651567, rel=1e-12
    )
    with pytest.raises(ValueError):
        E.log_mean(-1.0, 5.0)
    with pytest.raises(ValueError):
        E.lmdi({"roe": 10.0, "at": 0.0, "pm": 1.0, "em": 1.0}, {"roe": 12.0, "at": 1.0, "pm": 1.0, "em": 1.0})


def test_insufficient_and_negative_equity_insights() -> None:
    c = DEMO.copy()
    c.loc[2025, "net_worth"] = -50.0
    ins_neg = E.generate_insights(E.rate_company(c, IND, 2025))
    assert any(i.code == "NEGATIVE_EQUITY" for i in ins_neg)

    t0_1y = DEMO[["sales", "pat", "total_assets", "net_worth"]].loc[2025:2025]
    ins_ins = E.generate_insights(E.rate_company(t0_1y, IND, 2025))
    assert [i.code for i in ins_ins] == ["INSUFFICIENT_EVIDENCE"]

    t0_3y = DEMO[["sales", "pat", "total_assets", "net_worth"]].loc[2023:2025]
    ins_part = E.generate_insights(E.rate_company(t0_3y, IND, 2025))
    assert any(i.code == "PARTIAL_ASSESSMENT" for i in ins_part)

    c_cfo = DEMO.copy()
    c_cfo.loc[2025, "total_borrowings"] = 10.0
    c_cfo.loc[2025, "finance_cost"] = 10.0
    c_cfo.loc[2025, "current_assets"] = 20000.0
    c_cfo.loc[2025, "current_liabilities"] = 2000.0
    c_cfo.loc[2024, "cfo"] = -20.0
    c_cfo.loc[2025, "cfo"] = -30.0
    ins_cfo = E.generate_insights(E.rate_company(c_cfo, IND, 2025))
    assert any(i.code == "NEGATIVE_CFO_TWO_YEARS" for i in ins_cfo)
