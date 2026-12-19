"""M7 tests: DemoPharma rating parity, partial/insufficient guards, CSV/HTML exports, XSS safety."""
from __future__ import annotations

import json
import logging
import sys
from pathlib import Path

import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2 import engine as E  # noqa: E402
from version2.api.config import Settings  # noqa: E402
from version2.api.main import create_app  # noqa: E402
from version2.ingest import build_and_publish  # noqa: E402

V2_DIR = Path(__file__).resolve().parents[2]
KIT_DIR = V2_DIR / "reference_kit"
REAL_DERIVED = V2_DIR / "data" / "derived"
PACK_PATH = V2_DIR / "specs" / "industry_packs" / "pharma_in.yaml"


def _make_settings() -> Settings:
    return Settings(
        database_url="",
        cmie_display_mode="derived_only",
        oidc_mode="local",
        oidc_issuer="https://local.test",
        oidc_audience="v2",
        oidc_local_secret="secret-key-at-least-16-bytes",
        kms_mode="local",
        kms_local_master_key_b64="",
        ephemeral_ttl_seconds=3600,
        rate_limit_per_minute=200,
        allow_pool_contributions=False,
    )


def _write_fake_xlsx(path: Path, series: list[tuple[str, str, str, list[float]]], years: list[int]) -> None:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append([""] * (len(series) + 1))
    ws.append(["DCD:A:10"] + [s[0] for s in series])
    ws.append(["Description"] + [s[1] for s in series])
    ws.append(["Weight"] + ["NA"] * len(series))
    ws.append(["Frequency"] + ["A"] * len(series))
    ws.append(["Units"] + [s[2] for s in series])
    ws.append(["Region"] + ["NA"] * len(series))
    for i, fy in enumerate(years):
        ws.append([f"31-Mar-{fy}"] + [s[3][i] for s in series])
    wb.save(path)


@pytest.fixture()
def synth_derived(tmp_path: Path) -> Path:
    pack, _ = E.load_yaml_spec(PACK_PATH)
    smap, imap, pmap = pack["series_map"], pack["identity_series"], pack["published_targets"]
    yrs = list(range(2017, 2027))
    n = len(yrs)
    counts = [100.0] * 9 + [20.0]
    sales = [1000.0 + 50.0 * i for i in range(n)]
    ind_sales = [s * 0.9 for s in sales]
    non_fin = [s * 0.1 for s in sales]
    total_income = [s + 20.0 for s in sales]
    change_stock = [10.0] * n
    pat = [s * 0.12 for s in sales]
    total_expenses = [ti + cs - p for ti, cs, p in zip(total_income, change_stock, pat, strict=True)]
    pbt = [p * 1.25 for p in pat]
    tax = [pbt_i - p for pbt_i, p in zip(pbt, pat, strict=True)]
    assets = [s * 1.5 for s in sales]
    nw = [s * 1.0 for s in sales]
    pub_roe = [pat[0] / nw[0] * 100.0]
    for i in range(1, n):
        pub_roe.append(pat[i] / (0.5 * (nw[i] + nw[i - 1])) * 100.0)

    raw_dir = tmp_path / "raw"
    annual = raw_dir / "Annual Finances"
    annual.mkdir(parents=True)
    _write_fake_xlsx(
        annual / "synth.xlsx",
        [
            (smap["count"], "Count: Audited Corporate Sector Aggregates", "Numbers", counts),
            (smap["sales"], "Sales: Audited Corporate Sector Aggregates", "Rs. million", sales),
            (smap["total_income"], "Income", "Rs. million", total_income),
            (smap["other_income"], "Other income", "Rs. million", [10.0] * n),
            (smap["pbt"], "PBT", "Rs. million", pbt),
            (smap["finance_cost"], "Finance cost", "Rs. million", [20.0] * n),
            (smap["depreciation"], "Depreciation", "Rs. million", [40.0] * n),
            (smap["income_tax"], "Direct taxes", "Rs. million", tax),
            (smap["pat"], "PAT", "Rs. million", pat),
            (smap["prior_ext_income"], "Prior inc", "Rs. million", [5.0] * n),
            (smap["prior_ext_expenses"], "Prior exp", "Rs. million", [2.0] * n),
            (smap["total_assets"], "Total assets", "Rs. million", assets),
            (smap["net_worth"], "Net worth", "Rs. million", nw),
            (smap["total_borrowings"], "Borrowings", "Rs. million", [200.0] * n),
            (smap["current_assets"], "Current assets", "Rs. million", [500.0] * n),
            (smap["current_liabilities"], "Current liabilities", "Rs. million", [250.0] * n),
            (smap["inventories"], "Inventories", "Rs. million", [150.0] * n),
            (smap["trade_receivables"], "Receivables", "Rs. million", [200.0] * n),
            (smap["cash_and_bank"], "Cash", "Rs. million", [100.0] * n),
            (smap["cfo"], "CFO", "Rs. million", [p * 1.1 for p in pat]),
            (smap["rd_expense"], "R&D", "Rs. million", [40.0] * n),
            (smap["sales_growth_lfl"], "Sales YoY", "% change", [5.0] * n),
            (imap["change_in_stock"], "Change in stock", "Rs. million", change_stock),
            (imap["total_expenses"], "Expenses Total", "Rs. million", total_expenses),
            (imap["total_liabilities"], "Total liabilities", "Rs. million", assets),
            (imap["industrial_sales"], "Industrial sales", "Rs. million", ind_sales),
            (imap["non_fin_services_income"], "Non-financial services", "Rs. million", non_fin),
            (pmap["cmie_roe"], "CMIE ROE", "Per cent", pub_roe),
            (pmap["cmie_opm"], "CMIE OPM", "Per cent", [15.0] * n),
        ],
        yrs,
    )
    derived_dir = tmp_path / "derived"
    build_and_publish(raw_dir=raw_dir, derived_dir=derived_dir)
    return derived_dir


def test_demo_session_rating_reports_and_wipe(synth_derived: Path, caplog: pytest.LogCaptureFixture) -> None:
    client = TestClient(create_app(settings=_make_settings(), derived_dir=synth_derived))
    with caplog.at_level(logging.INFO, logger="v2.api"):
        demo_r = client.post("/v1/sessions/demo")
        assert demo_r.status_code == 200
        sid = demo_r.json()["session_id"]

        meta = client.get(f"/v1/sessions/{sid}")
        assert meta.status_code == 200 and 2025 in meta.json()["available_fys"]

        rated = client.post(f"/v1/sessions/{sid}/rate", json={"fy": 2025, "y0": 2021})
        assert rated.status_code == 200
        body = rated.json()
        json.dumps(body, allow_nan=False)
        assert body["rating"]["privacy_mode"] == "ephemeral"
        assert body["rating"]["spec_hash"] == E.load_rating_spec().spec_hash
        assert body["two_level_attribution"] is not None
        assert len(body["insights"]) >= 1

        csv_r = client.get(f"/v1/sessions/{sid}/report.csv?fy=2025")
        assert csv_r.status_code == 200
        assert "spec_hash" in csv_r.text and "method_version" in csv_r.text
        assert "data_version" in csv_r.text and "ephemeral" in csv_r.text

        html_r = client.get(f"/v1/sessions/{sid}/report.html?fy=2025&y0=2021")
        assert html_r.status_code == 200
        assert "Print / Save as PDF" in html_r.text
        assert body["rating"]["spec_hash"] in html_r.text

        assert client.delete(f"/v1/sessions/{sid}").status_code == 200
        assert client.get(f"/v1/sessions/{sid}").status_code == 404

    logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "DemoPharma" not in logs


def test_tier0_single_year_fy2026_and_xss_escape(synth_derived: Path) -> None:
    client = TestClient(create_app(settings=_make_settings(), derived_dir=synth_derived))
    demo = pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv")

    # Tier 0 (3 years) => capped & partial
    t0 = demo[["fy", "sales", "pat", "total_assets", "net_worth"]].iloc[-3:]
    cmap = {c: c for c in t0.columns}
    v_t0 = client.post(
        "/v1/data-lab/validate",
        json={
            "rows": t0.to_dict(orient="records"),
            "column_map": cmap,
            "unit": "inr_million",
            "company_name": "<script>alert(1)</script>",
        },
    ).json()
    r_t0 = client.post(f"/v1/sessions/{v_t0['session_id']}/rate", json={"fy": 2025}).json()
    assert r_t0["rating"]["overall"] in ("Yellow", "Red")
    assert r_t0["rating"]["partial"] == ["Financial Strength not assessed"]

    # HTML report must escape XSS company name
    html_r = client.get(f"/v1/sessions/{v_t0['session_id']}/report.html?fy=2025")
    assert "<script>alert(1)</script>" not in html_r.text
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html_r.text

    # Single year => Insufficient evidence
    v_1y = client.post(
        "/v1/data-lab/validate",
        json={
            "rows": demo[["fy", "sales", "pat", "total_assets", "net_worth"]].iloc[-1:].to_dict(orient="records"),
            "column_map": cmap,
            "unit": "inr_million",
        },
    ).json()
    r_1y = client.post(f"/v1/sessions/{v_1y['session_id']}/rate", json={"fy": 2025}).json()
    assert r_1y["rating"]["overall"] == "Insufficient evidence"

    # FY2026 provisional benchmark => withheld (Insufficient evidence)
    d26 = demo.copy()
    d26["fy"] = d26["fy"] + 1
    cmap_full = {c: c for c in d26.columns}
    v_26 = client.post(
        "/v1/data-lab/validate",
        json={"rows": d26.to_dict(orient="records"), "column_map": cmap_full, "unit": "inr_million"},
    ).json()
    r_26 = client.post(f"/v1/sessions/{v_26['session_id']}/rate", json={"fy": 2026}).json()
    assert r_26["rating"]["overall"] == "Insufficient evidence"


def test_real_snapshot_demopharma_parity_vs_reference_kit() -> None:
    if not (REAL_DERIVED / "pharma_in" / "latest.json").is_file():
        pytest.skip("Local Parquet snapshot not present in this environment")
    if str(KIT_DIR) not in sys.path:
        sys.path.insert(0, str(KIT_DIR))
    import reference_engine as REF  # type: ignore[import-not-found]

    ind = pd.read_csv(KIT_DIR / "industry_inputs.csv", index_col="fy")
    demo = E.to_rs_million(pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv").set_index("fy"), "inr_million")
    ref_res = REF.rate_company(demo, ind, 2025, segment="api")

    client = TestClient(create_app(settings=_make_settings(), derived_dir=REAL_DERIVED))
    sid = client.post("/v1/sessions/demo").json()["session_id"]
    api_res = client.post(f"/v1/sessions/{sid}/rate", json={"fy": 2025, "y0": 2021}).json()
    got = api_res["rating"]

    assert got["overall"] == ref_res["overall"]
    assert got["basis"] == ref_res["basis"]
    assert got["confidence"] == pytest.approx(ref_res["confidence"], abs=1e-9)
    for ind_id, ref_row in ref_res["indicators"].items():
        assert got["indicators"][ind_id]["colour"] == ref_row["colour"]
        assert got["indicators"][ind_id]["tau"] == pytest.approx(ref_row["tau"], abs=1e-9)
        assert got["indicators"][ind_id]["gap"] == pytest.approx(ref_row["gap"], abs=1e-9)
