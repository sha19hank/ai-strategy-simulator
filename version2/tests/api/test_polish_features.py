"""Tests for Batch 3 (transposed CSV, paste, unit hints) & Batch 4 (5 archetypes, comparison_series, tau)."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2.api.config import Settings  # noqa: E402
from version2.api.main import create_app  # noqa: E402

REAL_DERIVED = Path(__file__).resolve().parents[2] / "data" / "derived"


def _client() -> TestClient:
    s = Settings(
        database_url="",
        cmie_display_mode="derived_only",
        oidc_mode="local",
        oidc_issuer="https://local.test",
        oidc_audience="v2-api",
        oidc_local_secret="test-secret-key-at-least-32-bytes-long",
        kms_mode="local",
        kms_local_master_key_b64="",
        ephemeral_ttl_seconds=3600,
        rate_limit_per_minute=200,
        allow_pool_contributions=False,
    )
    return TestClient(create_app(settings=s))


def test_transposed_detection_transpose_paste_and_unit_hint() -> None:
    c = _client()
    tsv = (
        "Metric (INR Crore)\tFY23\tFY24\tFY25\n"
        "Sales\t1000\t1200\t1400\n"
        "PAT\t100\t130\t160\n"
        "Total Assets\t1500\t1700\t1900\n"
        "Net Worth\t900\t1030\t1190\n"
    )
    insp = c.post("/v1/data-lab/inspect-text", json={"text": tsv})
    assert insp.status_code == 200
    body = insp.json()
    assert body["likely_transposed"] is True
    assert body["suggested_unit"] == "inr_crore"

    flipped = c.post("/v1/data-lab/transpose", json={"headers": body["headers"], "rows": body["rows"]})
    assert flipped.status_code == 200
    fb = flipped.json()
    assert fb["likely_transposed"] is False
    assert fb["row_count"] == 3
    mapped = {m["raw_header"]: m["canonical_field"] for m in fb["mappings"]}
    assert mapped["Sales"] == "sales" and mapped["PAT"] == "pat"

    # Injection inside pasted text must still be blocked
    bad = c.post("/v1/data-lab/inspect-text", json={"text": "fy\tsales\n2025\t=SUM(1,2)\n"})
    assert bad.status_code == 400 and bad.json()["code"] == "FORMULA_INJECTION_BLOCKED"


def test_five_archetypes_comparison_series_and_tau_breakdown() -> None:
    if not (REAL_DERIVED / "pharma_in" / "latest.json").is_file():
        pytest.skip("Local Parquet snapshot not present")
    c = _client()
    archs = c.get("/v1/sessions/archetypes").json()["archetypes"]
    assert len(archs) == 5

    # 1. DebtFreeBiotech => debt_free ICR flag & distinct financials from DemoPharma
    sid_demo = c.post("/v1/sessions/demo?archetype=demopharma").json()["session_id"]
    r_demo = c.post(f"/v1/sessions/{sid_demo}/rate", json={"fy": 2025}).json()
    sid_df = c.post("/v1/sessions/demo?archetype=debt_free_biotech").json()["session_id"]
    r_df = c.post(f"/v1/sessions/{sid_df}/rate", json={"fy": 2025}).json()
    assert r_df["rating"]["indicators"]["icr"]["flag"] == "debt_free"
    assert r_df["rating"]["indicators"]["roe"]["value"] != r_demo["rating"]["indicators"]["roe"]["value"]
    assert len(r_df["comparison_series"]) >= 5
    assert "roe" in r_df["tau_breakdown"]
    assert "profitability" in r_df["pillar_members"]

    # DemoPharma HTML report: units, full G/Y/R stability, basis reconciliation, no 0.00 on rd_sales
    demo_html = c.get(f"/v1/sessions/{sid_demo}/report.html?fy=2025&y0=2021").text
    assert "Stability (G / Y / R)" in demo_html
    assert "94% Y" in demo_html and "6% R" in demo_html
    assert "Basis note:" in demo_html and "closing" in demo_html
    assert "↓ 0.12×" in demo_html
    assert "20.00%" in demo_html and "60.83d" in demo_html
    demo_csv = c.get(f"/v1/sessions/{sid_demo}/report.csv?fy=2025").text
    assert "indicator,unit,value," in demo_csv and "ratio_basis,average" in demo_csv

    # 2. HighLeverageMaker => leverage-driven ROE cap + explicit overall_trace & pre-gate* + no -0.000
    sid_hl = c.post("/v1/sessions/demo?archetype=high_leverage").json()["session_id"]
    r_hl = c.post(f"/v1/sessions/{sid_hl}/rate", json={"fy": 2025}).json()
    assert r_hl["rating"]["indicators"]["roe"].get("tag") == "leverage-driven"
    assert r_hl["overall_trace"]["overall"] == "Red"
    assert any(o["scope"] == "roe" for o in r_hl["overall_trace"]["overrides"])
    hl_html = c.get(f"/v1/sessions/{sid_hl}/report.html?fy=2025").text
    assert "How the Overall Rating Was Decided" in hl_html
    assert "pre-gate*" in hl_html
    assert "-0.000" not in hl_html
    assert "↓ 2.09×" in hl_html

    # 3. LossBurnAPI => loss_and_cash_burn flag (never Green!), 2-yr CFO cap surfaced, attribution explained
    sid_lb = c.post("/v1/sessions/demo?archetype=loss_burn_api").json()["session_id"]
    r_lb = c.post(f"/v1/sessions/{sid_lb}/rate", json={"fy": 2025}).json()
    assert r_lb["rating"]["indicators"]["cfo_pat"]["flag"] == "loss_and_cash_burn"
    assert r_lb["rating"]["indicators"]["cfo_pat"]["colour"] == "Red"
    assert any(i["code"] == "NEGATIVE_CFO_TWO_YEARS" for i in r_lb["insights"])
    assert any("negative CFO" in o["reason"] for o in r_lb["overall_trace"]["overrides"])
    lb_html = c.get(f"/v1/sessions/{sid_lb}/report.html?fy=2025").text
    assert "Unavailable for this period" in lb_html
    assert "unaudited inputs" in lb_html

    # 4. Tier0Startup => partial badge & explicit missing Strength row in HTML
    sid_t0 = c.post("/v1/sessions/demo?archetype=tier0_startup").json()["session_id"]
    r_t0 = c.post(f"/v1/sessions/{sid_t0}/rate", json={"fy": 2025}).json()
    assert r_t0["rating"]["partial"] == ["Financial Strength not assessed"]
    assert r_t0["rating"]["overall"] in ("Yellow", "Red")
    t0_html = c.get(f"/v1/sessions/{sid_t0}/report.html?fy=2025").text
    assert "Partial" in t0_html
    assert "Not assessed (missing)" in t0_html
    assert "partial fields" in t0_html

    # Unknown archetype => 404
    assert c.post("/v1/sessions/demo?archetype=nonexistent").status_code == 404
