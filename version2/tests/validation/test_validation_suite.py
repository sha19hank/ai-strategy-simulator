"""M9 validation suite: sensitivity sweeps, Dirichlet weights, placebos, and API fuzzing."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from hypothesis import given, settings
from hypothesis import strategies as st

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2 import engine as E  # noqa: E402
from version2.api.config import Settings  # noqa: E402
from version2.api.main import create_app  # noqa: E402

V2_DIR = Path(__file__).resolve().parents[2]
KIT_DIR = V2_DIR / "reference_kit"
SPECS_DIR = V2_DIR / "specs"
REAL_DERIVED = V2_DIR / "data" / "derived"
IND = pd.read_csv(KIT_DIR / "industry_inputs.csv", index_col="fy")
DEMO = E.to_rs_million(
    pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv").set_index("fy"), "inr_million"
)


def _prod_like_settings(oidc_mode: str = "local") -> Settings:
    return Settings(
        database_url="",
        cmie_display_mode="derived_only",
        oidc_mode=oidc_mode,
        oidc_issuer="https://local.test",
        oidc_audience="v2-api",
        oidc_local_secret="test-secret-key-at-least-32-bytes-long",
        kms_mode="local",
        kms_local_master_key_b64="",
        ephemeral_ttl_seconds=3600,
        rate_limit_per_minute=1000,
        allow_pool_contributions=False,
    )


def test_kappa_and_rel_floor_sensitivity_monotonic() -> None:
    """Increasing kappa or rel_floor must never shrink any indicator tolerance tau."""
    raw_base, _ = E.load_yaml_spec(SPECS_DIR / "rating_spec_0.2.0.yaml")

    prev_taus: dict[str, float] = {}
    for kappa in (0.5, 0.75, 1.0, 1.25, 1.5):
        raw = {**raw_base, "kappa": {**raw_base["kappa"], "industry_history": kappa}}
        spec = E.parse_rating_spec(raw)
        res = E.rate_company(DEMO, IND, 2025, segment="api", spec=spec)
        for ind_id, row in res["indicators"].items():
            tau = float(row["tau"])
            if ind_id in prev_taus:
                assert tau >= prev_taus[ind_id] - 1e-12, (ind_id, kappa)
            prev_taus[ind_id] = tau

    prev_rel_taus: dict[str, float] = {}
    for rho in (0.0, 0.05, 0.10, 0.15, 0.20):
        raw = {**raw_base, "rel_floor": rho}
        spec = E.parse_rating_spec(raw)
        res = E.rate_company(DEMO, IND, 2025, segment="api", spec=spec)
        for ind_id, row in res["indicators"].items():
            tau = float(row["tau"])
            if ind_id in prev_rel_taus:
                assert tau >= prev_rel_taus[ind_id] - 1e-12, (ind_id, rho)
            prev_rel_taus[ind_id] = tau


def test_dirichlet_pillar_weight_stability_on_demopharma() -> None:
    """Check overall signal stability across 500 Dirichlet perturbations of indicator weights."""
    base = E.rate_company(DEMO, IND, 2025, segment="api")
    spec = E.load_rating_spec()
    ind_map = spec.indicator_map()
    score_map = {"Green": 1.0, "Yellow": 0.0, "Red": -1.0}

    pillar_items: dict[str, list[float]] = {}
    for ind_id, row in base["indicators"].items():
        if ind_map[ind_id].direction == 0 or row["colour"] == "n/a":
            continue
        pillar_items.setdefault(ind_map[ind_id].pillar, []).append(score_map[row["colour"]])

    rng = np.random.default_rng(2026)
    matches = 0
    draws = 500
    for _ in range(draws):
        cols: list[str] = []
        for vals in pillar_items.values():
            w = rng.dirichlet(np.ones(len(vals)) * 4.0)
            s = float(np.dot(w, vals))
            cols.append("Green" if s > spec.pillar_green_above else ("Red" if s < spec.pillar_red_below else "Yellow"))
        overall = (
            "Red"
            if cols.count("Red") >= 2
            else ("Green" if cols.count("Green") >= 3 else "Yellow")
        )
        if overall == base["overall"]:
            matches += 1
    assert matches / draws >= 0.80


def test_placebo_exact_benchmark_and_extreme_controls() -> None:
    """Null/extreme control checks: exact benchmark => all Yellow; dominant => Green; negative NW => Red."""
    bench = E.build_industry_benchmark(IND, 2025, company_index=DEMO.index)
    spec = E.load_rating_spec()

    # 1. Exact benchmark values => every coloured indicator classifies Yellow (zero false signals)
    for ispec in spec.indicators:
        if ispec.direction == 0 or ispec.id not in bench.indicators:
            continue
        b = bench.indicators[ispec.id]
        r_exact = E.rate_indicator(b.value, b.value, ispec, b.sigma, bench.coverage_ratio, spec=spec)
        assert r_exact["colour"] == "Yellow", ispec.id

        # Strictly inside +/- 0.5 * tau noise => still Yellow
        tau = float(r_exact["tau"])
        r_noise = E.rate_indicator(
            b.value + 0.5 * tau, b.value, ispec, b.sigma, bench.coverage_ratio, spec=spec
        )
        assert r_noise["colour"] == "Yellow", ispec.id

    # 2. Strictly dominant synthetic company => Green overall
    dom = DEMO.copy()
    dom["pat"] = dom["sales"] * 0.35
    dom["pbt"] = dom["pat"] * 1.25
    dom["income_tax"] = dom["pbt"] - dom["pat"]
    dom["finance_cost"] = 5.0
    dom["total_borrowings"] = 10.0
    dom["depreciation"] = 50.0
    dom["other_income"] = 0.0
    dom["inventories"] = dom["sales"] * 0.05
    dom["trade_receivables"] = dom["sales"] * 0.05
    dom["current_assets"] = dom["current_liabilities"] * 4.0
    dom["cfo"] = dom["pat"] * 1.3
    dom.loc[2025, "sales"] = dom.loc[2024, "sales"] * 1.45
    dom.loc[2025, "pat"] = dom.loc[2025, "sales"] * 0.35
    dom.loc[2025, "pbt"] = dom.loc[2025, "pat"] * 1.25
    dom.loc[2025, "cfo"] = dom.loc[2025, "pat"] * 1.3
    dom_res = E.rate_company(dom, IND, 2025, segment="mixed")
    assert dom_res["overall"] == "Green"

    # 3. Distressed negative-equity company => Red overall
    dist = DEMO.copy()
    dist.loc[2025, "net_worth"] = -250.0
    dist_res = E.rate_company(dist, IND, 2025, segment="mixed")
    assert dist_res["overall"] == "Red"


@settings(max_examples=40, deadline=None)
@given(
    fy=st.integers(min_value=-100, max_value=9999),
    metric=st.text(alphabet="abcdefghijklmnopqrstuvwxyz_/.0123456789", min_size=1, max_size=24),
)
def test_api_fuzz_never_500(fy: int, metric: str) -> None:
    """Property fuzz over query/path inputs: API must never crash with HTTP 500."""
    client = TestClient(create_app(settings=_prod_like_settings()))
    r1 = client.get(f"/v1/industries/pharma_in/benchmarks?fy={fy}")
    assert r1.status_code < 500
    r2 = client.get(f"/v1/industries/pharma_in/metrics/{metric}")
    assert r2.status_code < 500
    # Strict RFC-8259 JSON check on every non-empty JSON response
    if r1.headers.get("content-type", "").startswith("application/"):
        json.dumps(r1.json(), allow_nan=False)


def test_path_traversal_and_malformed_inputs_never_500() -> None:
    client = TestClient(create_app(settings=_prod_like_settings()))
    for path in (
        "/v1/methodology/spec/..%2F..%2Fetc%2Fpasswd",
        "/v1/templates/..%2F..%2FAGENTS.md.csv",
        "/v1/industries/..%2Fsecret/overview",
        "/v1/sessions/nonexistent/rate",
    ):
        resp = client.get(path) if "rate" not in path else client.post(path, json={"fy": 2025})
        assert resp.status_code in (400, 404, 422), (path, resp.status_code)

    bad_json = client.post(
        "/v1/data-lab/validate",
        content=b"{not valid json",
        headers={"Content-Type": "application/json"},
    )
    assert bad_json.status_code == 422


def test_full_demopharma_acceptance_walkthrough() -> None:
    if not (REAL_DERIVED / "pharma_in" / "latest.json").is_file():
        pytest.skip("Local Parquet snapshot not present in this environment")
    client = TestClient(create_app(settings=_prod_like_settings()))
    ov = client.get("/v1/industries/pharma_in/overview").json()
    assert ov["headline_fy"] == 2025
    assert ov["headline_signals"]["roe"] == pytest.approx(15.52, abs=0.05)

    sid = client.post("/v1/sessions/demo").json()["session_id"]
    rated = client.post(f"/v1/sessions/{sid}/rate", json={"fy": 2025, "y0": 2021}).json()
    assert rated["rating"]["overall"] == "Yellow"
    assert rated["rating"]["confidence_label"] == "High"
    assert rated["rating"]["confidence"] == pytest.approx(0.865, abs=0.005)
    html_r = client.get(f"/v1/sessions/{sid}/report.html?fy=2025&y0=2021")
    assert html_r.status_code == 200 and "n/a%" not in html_r.text
    assert client.delete(f"/v1/sessions/{sid}").status_code == 200
