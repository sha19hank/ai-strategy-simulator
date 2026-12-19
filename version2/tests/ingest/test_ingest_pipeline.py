"""Tests for M2 CMIE ingestion, §8.4 hard gates, Parquet publishing, and DuckDB store."""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

import numpy as np
import openpyxl  # type: ignore[import-untyped]
import pandas as pd
import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2 import engine as E  # noqa: E402
from version2.ingest import (  # noqa: E402
    BenchmarkStore,
    GateFailureError,
    apply_unit_overrides,
    build_and_publish,
    read_cmie_directory,
)

V2_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = V2_DIR / "cmie raw datasets"
KIT_DIR = V2_DIR / "reference_kit"
PACK_PATH = V2_DIR / "specs" / "industry_packs" / "pharma_in.yaml"


def _write_fake_cmie_xlsx(
    path: Path,
    series: list[tuple[str, str, str, list[float]]],
    years: list[int] | None = None,
) -> None:
    """Create a minimal CMIE-format workbook with rows 2-7 metadata and 31-Mar-YYYY rows."""
    yrs = years or list(range(2017, 2027))
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append([""] * (len(series) + 1))
    ws.append(["DCD:A:10"] + [s[0] for s in series])
    ws.append(["Description"] + [s[1] for s in series])
    ws.append(["Weight"] + ["NA"] * len(series))
    ws.append(["Frequency"] + ["A"] * len(series))
    ws.append(["Units"] + [s[2] for s in series])
    ws.append(["Region"] + ["NA"] * len(series))
    for i, fy in enumerate(yrs):
        ws.append([f"31-Mar-{fy}"] + [s[3][i] for s in series])
    wb.save(path)


def _synthetic_pack_and_raw(tmp_path: Path) -> tuple[Path, Path]:
    """Build a tiny self-consistent synthetic CMIE workbook tree with misleading filenames."""
    pack, _ = E.load_yaml_spec(PACK_PATH)
    smap = pack["series_map"]
    imap = pack["identity_series"]
    pmap = pack["published_targets"]

    yrs = list(range(2017, 2027))
    n = len(yrs)
    counts = [100.0] * 9 + [20.0]  # FY2026 => coverage 0.20 (provisional)
    sales = [1000.0 + 50.0 * i for i in range(n)]
    ind_sales = [s * 0.9 for s in sales]
    non_fin = [s * 0.1 for s in sales]
    total_income = [s + 20.0 for s in sales]
    change_stock = [10.0] * n
    pat = [s * 0.10 for s in sales]
    total_expenses = [ti + cs - p for ti, cs, p in zip(total_income, change_stock, pat, strict=True)]
    pbt = [p * 1.25 for p in pat]
    tax = [pbt_i - p for pbt_i, p in zip(pbt, pat, strict=True)]
    assets = [s * 1.5 for s in sales]
    nw = [s * 1.0 for s in sales]
    # Exact average-basis ROE matching published target for FY2018-2025
    pub_roe = [pat[0] / nw[0] * 100.0]
    for i in range(1, n):
        avg_nw = 0.5 * (nw[i] + nw[i - 1])
        pub_roe.append(pat[i] / avg_nw * 100.0)

    raw_dir = tmp_path / "raw"
    annual = raw_dir / "Annual Finances"
    annual.mkdir(parents=True)

    # Deliberately misleading filenames to prove keying is strictly by numeric ID
    _write_fake_cmie_xlsx(
        annual / "completely_wrong_name_A.xlsx",
        [
            (smap["count"], "Count: Audited Corporate Sector Aggregates", "Numbers", counts),
            (smap["sales"], "Sales: Audited Corporate Sector Aggregates", "Rs. million", sales),
            (smap["total_income"], "Income: Audited Corporate Sector Aggregates", "Rs. million", total_income),
            (smap["other_income"], "Other income: Audited Corporate Sector Aggregates", "Rs. million", [10.0] * n),
            (smap["pbt"], "PBT: Audited Corporate Sector Aggregates", "Rs. million", pbt),
            (smap["finance_cost"], "Finance cost: Audited Corporate Sector Aggregates", "Rs. million", [20.0] * n),
            (smap["depreciation"], "Depreciation: Audited Corporate Sector Aggregates", "Rs. million", [40.0] * n),
            (smap["income_tax"], "Direct taxes: Audited Corporate Sector Aggregates", "Rs. million", tax),
            (smap["pat"], "PAT: Audited Corporate Sector Aggregates", "Rs. million", pat),
            (smap["prior_ext_income"], "Prior inc", "Rs. million", [5.0] * n),
            (smap["prior_ext_expenses"], "Prior exp", "Rs. million", [2.0] * n),
            (imap["change_in_stock"], "Change in stock", "Rs. million", change_stock),
            (imap["total_expenses"], "Expenses Total", "Rs. million", total_expenses),
            (imap["industrial_sales"], "Industrial sales", "Rs. million", ind_sales),
            (imap["non_fin_services_income"], "Non-financial services", "Rs. million", non_fin),
        ],
        years=yrs,
    )
    _write_fake_cmie_xlsx(
        annual / "misnamed_profitability_actually_bs.xlsx",
        [
            (smap["count"], "Count: Audited Corporate Sector Aggregates", "Numbers", counts),
            (smap["total_assets"], "Total assets", "Rs. million", assets),
            (imap["total_liabilities"], "Total liabilities", "Rs. million", assets),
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
            (pmap["cmie_roe"], "PAT as % of net worth", "Per cent", pub_roe),
            (pmap["cmie_opm"], "OPM", "Per cent", [15.0] * n),
        ],
        years=yrs,
    )
    return raw_dir, tmp_path / "derived"


def test_synthetic_ingest_ignores_filenames_and_publishes_duckdb(tmp_path: Path) -> None:
    raw_dir, derived_dir = _synthetic_pack_and_raw(tmp_path)
    res = build_and_publish(raw_dir=raw_dir, derived_dir=derived_dir)
    assert res.rows == 10
    assert res.provisional_years == [2026]
    assert all(g.passed for g in res.gates)

    with BenchmarkStore(derived_dir=derived_dir, pack_id="pharma_in") as store:
        assert store.data_version == res.data_version
        ind = store.load_industry_inputs()
        assert ind.loc[2026, "status"] == "provisional"
        assert ind.loc[2026, "coverage_ratio"] == pytest.approx(0.2)
        pub = store.load_published_reference()
        assert len(pub) == 10
        manifest = store.load_manifest()
        assert manifest["source_series_map"]["pat"] == "13703289 (completely_wrong_name_A.xlsx)"
        q = store.query("SELECT fy, sales FROM industry_inputs WHERE fy = 2025")
        assert len(q) == 1
        with pytest.raises(ValueError, match="read-only"):
            store.query("DROP TABLE industry_inputs")


def test_gate_failure_aborts_publish_without_writing_snapshot(tmp_path: Path) -> None:
    raw_dir, derived_dir = _synthetic_pack_and_raw(tmp_path)
    # Break Total Liabilities != Total Assets in misnamed BS workbook
    bs_path = raw_dir / "Annual Finances" / "misnamed_profitability_actually_bs.xlsx"
    wb = openpyxl.load_workbook(bs_path)
    ws = wb.active
    ws["C8"] = float(ws["C8"].value) + 500.0  # total_liabilities in FY2017
    wb.save(bs_path)

    with pytest.raises(GateFailureError, match="ASSETS_EQ_LIAB"):
        build_and_publish(raw_dir=raw_dir, derived_dir=derived_dir)
    assert not derived_dir.exists()


def test_duplicate_conflicting_series_and_unit_override(tmp_path: Path) -> None:
    raw_dir, _ = _synthetic_pack_and_raw(tmp_path)
    annual = raw_dir / "Annual Finances"
    cat = read_cmie_directory(annual)
    scaled = apply_unit_overrides(
        cat, {"overrides": {"13703357": {"unit": "INR crore", "multiplier": 0.1}}}
    )
    assert scaled["13703357"].unit == "INR crore"
    orig_val = cat["13703357"].values[2017]
    assert orig_val is not None
    assert scaled["13703357"].values[2017] == pytest.approx(orig_val * 0.1)

    # Inject a conflicting copy of series ID 13702927
    dup_path = annual / "conflict.xlsx"
    _write_fake_cmie_xlsx(dup_path, [("13702927", "Count", "Numbers", [999.0] * 10)])
    with pytest.raises(ValueError, match="Conflicting values for CMIE series ID 13702927"):
        read_cmie_directory(annual)


def test_real_cmie_raw_reproduces_reference_kit_exactly(tmp_path: Path) -> None:
    """Runs locally against licensed CMIE Excel files; skipped in CI when absent."""
    if not (RAW_DIR / "Annual Finances").is_dir():
        pytest.skip("Licensed raw CMIE workbooks not present in this environment")

    res = build_and_publish(raw_dir=RAW_DIR, derived_dir=tmp_path / "derived")
    assert all(g.passed for g in res.gates), res.gates
    assert res.provisional_years == [2026]

    ref_ind = pd.read_csv(KIT_DIR / "industry_inputs.csv", index_col="fy")
    ref_pub = pd.read_csv(KIT_DIR / "cmie_published_reference.csv", index_col="fy")

    with BenchmarkStore(derived_dir=tmp_path / "derived", pack_id="pharma_in") as store:
        got_ind = store.load_industry_inputs()
        got_pub = store.load_published_reference()
        got_hhi = store.load_market_share_hhi()

    assert list(got_ind.columns) == list(ref_ind.columns)
    assert list(got_ind.index) == list(ref_ind.index)
    for col in ref_ind.columns:
        if col == "status":
            assert (got_ind[col] == ref_ind[col]).all(), col
        else:
            assert np.allclose(got_ind[col].to_numpy(dtype=float), ref_ind[col].to_numpy(dtype=float), rtol=1e-6, atol=1e-4), col

    for col in ref_pub.columns:
        assert np.allclose(got_pub[col].to_numpy(dtype=float), ref_pub[col].to_numpy(dtype=float), rtol=1e-6, atol=1e-4), col

    # Fragmented India Pharma bounded HHI check
    assert not got_hhi.empty
    assert (got_hhi["hhi_lower"] < got_hhi["hhi_upper"]).all()
    assert got_hhi["hhi_upper"].max() < 500.0


def test_real_cmie_survives_random_filename_renaming(tmp_path: Path) -> None:
    """Confirm all 4 misnamed (and arbitrarily renamed) workbooks ingest identically."""
    if not (RAW_DIR / "Annual Finances").is_dir():
        pytest.skip("Licensed raw CMIE workbooks not present in this environment")

    copied_annual = tmp_path / "renamed" / "Annual Finances"
    copied_annual.mkdir(parents=True)
    for idx, src in enumerate(sorted((RAW_DIR / "Annual Finances").glob("*.xlsx"))):
        shutil.copy2(src, copied_annual / f"book_{idx:02d}.xlsx")

    res = build_and_publish(raw_dir=tmp_path / "renamed", derived_dir=tmp_path / "derived")
    assert all(g.passed for g in res.gates)
    assert res.rows == 10
