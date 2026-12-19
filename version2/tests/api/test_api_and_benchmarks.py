"""Tests for M4 FastAPI endpoints, CMIE_DISPLAY_MODE gating, L0-L3 providers, and continuity."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2 import engine as E  # noqa: E402
from version2.api.config import Settings  # noqa: E402
from version2.api.display import RAW_MONEY_KEYS  # noqa: E402
from version2.api.main import create_app  # noqa: E402
from version2.api.repos import BenchmarkRepo  # noqa: E402
from version2.benchmarks import (  # noqa: E402
    CommunityPoolBenchmarkProvider,
    CuratedPeerBenchmarkProvider,
    IndustryBenchmarkProvider,
    apply_k_anonymity_suppression,
    continuity_report,
)
from version2.ingest import build_and_publish  # noqa: E402

V2_DIR = Path(__file__).resolve().parents[2]
PACK_PATH = V2_DIR / "specs" / "industry_packs" / "pharma_in.yaml"
REAL_DERIVED = V2_DIR / "data" / "derived"
KIT_DIR = V2_DIR / "reference_kit"


def _write_fake_xlsx(
    path: Path,
    series: list[tuple[str, str, str, list[float]]],
    years: list[int],
) -> None:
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
def synthetic_derived_dir(tmp_path: Path) -> Path:
    pack, _ = E.load_yaml_spec(PACK_PATH)
    smap = pack["series_map"]
    imap = pack["identity_series"]
    pmap = pack["published_targets"]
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


def _make_settings(mode: str, rate_limit: int = 100) -> Settings:
    return Settings(
        database_url="",
        cmie_display_mode="full" if mode == "full" else "derived_only",
        oidc_mode="local",
        oidc_issuer="https://local.test",
        oidc_audience="v2",
        oidc_local_secret="secret-key-at-least-16-bytes",
        kms_mode="local",
        kms_local_master_key_b64="",
        ephemeral_ttl_seconds=3600,
        rate_limit_per_minute=rate_limit,
        allow_pool_contributions=False,
    )


def _assert_no_raw_keys(obj: object) -> None:
    if isinstance(obj, dict):
        overlap = set(obj.keys()) & RAW_MONEY_KEYS
        assert not overlap, f"Leaked raw CMIE keys in derived_only mode: {overlap}"
        for v in obj.values():
            _assert_no_raw_keys(v)
    elif isinstance(obj, list):
        for item in obj:
            _assert_no_raw_keys(item)


def test_openapi_and_derived_only_gating(synthetic_derived_dir: Path) -> None:
    app = create_app(settings=_make_settings("derived_only"), derived_dir=synthetic_derived_dir)
    client = TestClient(app)

    spec_paths = client.get("/openapi.json").json()["paths"]
    for expected in (
        "/health",
        "/v1/industries/{industry_id}/overview",
        "/v1/industries/{industry_id}/metrics/{metric}",
        "/v1/industries/{industry_id}/benchmarks",
        "/v1/methodology/spec/{version}",
        "/v1/data-requirements",
        "/v1/templates/{tier}.csv",
    ):
        assert expected in spec_paths

    assert client.get("/health").json()["cmie_display_mode"] == "derived_only"

    ov = client.get("/v1/industries/pharma_in/overview")
    assert ov.status_code == 200
    body = ov.json()
    _assert_no_raw_keys(body)
    assert body["headline_fy"] == 2025
    assert body["provisional_years"] == [2026]
    # Strict RFC-8259 JSON
    json.dumps(body, allow_nan=False)

    # Derived metric allowed
    m_roe = client.get("/v1/industries/pharma_in/metrics/roe")
    assert m_roe.status_code == 200
    assert len(m_roe.json()["points"]) == 10

    # Raw rupee metric explicitly blocked in derived_only mode
    m_sales = client.get("/v1/industries/pharma_in/metrics/sales")
    assert m_sales.status_code == 403
    assert m_sales.headers["content-type"].startswith("application/problem+json")
    assert m_sales.json()["code"] == "CMIE_RAW_SERIES_RESTRICTED"

    # Benchmarks endpoint strips mean_firm_sales in derived_only mode
    bm = client.get("/v1/industries/pharma_in/benchmarks?fy=2025")
    assert bm.status_code == 200
    _assert_no_raw_keys(bm.json())


def test_full_mode_returns_raw_aggregates_and_errors(synthetic_derived_dir: Path) -> None:
    app = create_app(settings=_make_settings("full"), derived_dir=synthetic_derived_dir)
    client = TestClient(app)

    ov = client.get("/v1/industries/pharma_in/overview").json()
    assert "raw_aggregates" in ov["series"][0]

    m_sales = client.get("/v1/industries/pharma_in/metrics/sales")
    assert m_sales.status_code == 200
    assert m_sales.json()["points"][0]["unit"] == "inr_million"

    bm = client.get("/v1/industries/pharma_in/benchmarks?fy=2025").json()
    assert bm["mean_firm_sales"] > 0

    assert client.get("/v1/industries/unknown_ind/overview").status_code == 404
    assert client.get("/v1/industries/pharma_in/metrics/no_such_metric").status_code == 404
    assert client.get("/v1/industries/pharma_in/benchmarks?fy=2005").status_code == 404
    assert client.get("/v1/industries/pharma_in/benchmarks?fy=1999").status_code == 422

    spec_resp = client.get("/v1/methodology/spec/0.2.0").json()
    assert spec_resp["spec_hash"] == E.load_rating_spec().spec_hash
    assert client.get("/v1/methodology/spec/9.9.9").status_code == 404

    dr = client.get("/v1/data-requirements").json()
    assert "T0" in dr["tiers"] and "roe" in dr["unlock_rules"]

    tpl = client.get("/v1/templates/minimum.csv")
    assert tpl.status_code == 200 and tpl.headers["content-type"].startswith("text/csv")
    assert client.get("/v1/templates/badtier.csv").status_code == 404


def test_rate_limit_returns_rfc7807_429(synthetic_derived_dir: Path) -> None:
    app = create_app(
        settings=_make_settings("derived_only", rate_limit=2),
        derived_dir=synthetic_derived_dir,
    )
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    assert client.get("/health").status_code == 200
    r3 = client.get("/health")
    assert r3.status_code == 429
    assert r3.json()["code"] == "RATE_LIMITED"


def test_l2_peer_provider_and_continuity_report(synthetic_derived_dir: Path) -> None:
    repo = BenchmarkRepo(derived_dir=synthetic_derived_dir, pack_id="pharma_in")
    l1_provider = IndustryBenchmarkProvider(repo=repo)
    l1_bench, _ = l1_provider.resolve(fy=2025)

    # Disabled L2 falls back cleanly
    p_off = CuratedPeerBenchmarkProvider(pd.DataFrame(), fallback=l1_provider, enabled=False)
    b_off, meta_off = p_off.resolve(fy=2025, segment="api")
    assert b_off.level == "L0_L1" and meta_off["fallback_used"] is True

    # Small peer pool (8 peers) => band_only warning
    rng = np.random.default_rng(42)
    small_peers = pd.DataFrame(
        {
            "fy": [2025] * 8,
            "segment": ["api"] * 8,
            "roe": rng.normal(24.0, 2.0, 8),
            "pm": rng.normal(20.0, 2.0, 8),
            "op_margin": rng.normal(26.0, 2.0, 8),
            "at": rng.normal(0.7, 0.05, 8),
            "de": rng.normal(0.2, 0.05, 8),
            "icr": rng.normal(10.0, 2.0, 8),
            "current_ratio": rng.normal(2.0, 0.2, 8),
            "cfo_pat": rng.normal(0.9, 0.1, 8),
            "inv_days": rng.normal(75.0, 5.0, 8),
            "rec_days": rng.normal(90.0, 5.0, 8),
            "sales_growth": rng.normal(12.0, 3.0, 8),
            "sales": rng.normal(10000.0, 1000.0, 8),
            "em": rng.normal(1.5, 0.1, 8),
            "roa": rng.normal(15.0, 1.0, 8),
        }
    )
    p_small = CuratedPeerBenchmarkProvider(small_peers, fallback=l1_provider, enabled=True)
    b_small, meta_small = p_small.resolve(fy=2025, segment="api")
    assert b_small.level == "L2_peer"
    assert b_small.dispersion_source == "peer_pool"
    assert meta_small["band_only"] is True

    # Continuity report compares L1 vs L2 on DemoPharma
    demo = E.to_rs_million(
        pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv").set_index("fy"), "inr_million"
    )
    rep = continuity_report(
        companies={"DemoPharma": demo},
        fy=2025,
        bench_before=l1_bench,
        bench_after=b_small,
        segment="api",
    )
    assert rep["n_companies"] == 1
    assert rep["level_before"] == "L0_L1" and rep["level_after"] == "L2_peer"
    assert rep["indicator_flip_count"] >= 1  # ROE shifts sharply vs 24% peer median


def test_l3_k_anonymity_and_complementary_suppression(synthetic_derived_dir: Path) -> None:
    cells = pd.DataFrame(
        [
            {"fy": 2025, "segment": "biologics", "contributor_count": 4, "metrics_band": {"roe": "Green"}},
            {"fy": 2025, "segment": "cdmo_cro", "contributor_count": 12, "metrics_band": {"roe": "Yellow"}},
            {"fy": 2025, "segment": "api", "contributor_count": 25, "metrics_band": {"roe": "Green"}},
        ]
    )
    checked = apply_k_anonymity_suppression(cells, k_min=10)
    by_seg = checked.set_index("segment")
    # Primary suppression on biologics (4 < 10) + complementary suppression on cdmo_cro (12)
    assert bool(by_seg.loc["biologics", "suppressed"]) is True
    assert bool(by_seg.loc["cdmo_cro", "suppressed"]) is True
    assert by_seg.loc["cdmo_cro", "suppression_reason"] == "complementary"
    assert bool(by_seg.loc["api", "suppressed"]) is False

    repo = BenchmarkRepo(derived_dir=synthetic_derived_dir, pack_id="pharma_in")
    l1 = IndustryBenchmarkProvider(repo=repo)
    p_off = CommunityPoolBenchmarkProvider(cells, fallback=l1, enabled=False)
    assert p_off.get_public_cells(2025) == []

    p_on = CommunityPoolBenchmarkProvider(cells, fallback=l1, enabled=True, k_min=10)
    pub_cells = {c["segment"]: c for c in p_on.get_public_cells(2025)}
    assert pub_cells["biologics"]["metrics_band"] is None
    assert pub_cells["cdmo_cro"]["metrics_band"] is None
    assert pub_cells["api"]["metrics_band"] == {"roe": "Green"}


def test_real_snapshot_api_smoke() -> None:
    if not (REAL_DERIVED / "pharma_in" / "latest.json").is_file():
        pytest.skip("Local Parquet snapshot not present in this environment")
    app = create_app(settings=_make_settings("derived_only"), derived_dir=REAL_DERIVED)
    client = TestClient(app)
    ov = client.get("/v1/industries/pharma_in/overview").json()
    _assert_no_raw_keys(ov)
    assert ov["headline_fy"] == 2025
    assert ov["provisional_years"] == [2026]
    assert len(ov["bounded_hhi"]) > 0
