"""Assemble canonical industry frames, run §8.4 gates, publish versioned Parquet snapshots."""
from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pandas as pd

from version2.engine import bounded_hhi, load_yaml_spec

from .gates import GateResult, run_identity_gates
from .reader import SeriesRecord, read_cmie_directory, read_market_share_panel

V2_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW_DIR = V2_ROOT / "cmie raw datasets"
DEFAULT_DERIVED_DIR = V2_ROOT / "data" / "derived"
DEFAULT_PACK_PATH = V2_ROOT / "specs" / "industry_packs" / "pharma_in.yaml"
DEFAULT_UNIT_FIXES_PATH = V2_ROOT / "specs" / "unit_fixes.yaml"

INDUSTRY_COLUMNS: tuple[str, ...] = (
    "count",
    "coverage_ratio",
    "status",
    "sales",
    "total_income",
    "other_income",
    "pbt",
    "finance_cost",
    "depreciation",
    "income_tax",
    "pat",
    "exceptional_items",
    "total_assets",
    "net_worth",
    "total_borrowings",
    "current_assets",
    "current_liabilities",
    "inventories",
    "trade_receivables",
    "cash_and_bank",
    "cfo",
    "rd_expense",
    "sales_growth_lfl",
)


@dataclass(frozen=True)
class PublishResult:
    """Result returned after a verified Parquet snapshot publish."""

    data_version: str
    snapshot_dir: Path
    manifest_path: Path
    gates: list[GateResult]
    rows: int
    provisional_years: list[int]


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _require_series(catalog: dict[str, SeriesRecord], sid: str, field_name: str) -> SeriesRecord:
    if sid not in catalog:
        raise KeyError(f"Required CMIE series ID '{sid}' for '{field_name}' not found in raw files")
    return catalog[sid]


def assemble_frames(
    catalog: dict[str, SeriesRecord],
    pack: dict[str, Any],
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, dict[str, str]]:
    """Assemble (industry_inputs, identity_df, published_ref, source_files_by_field)."""
    smap: dict[str, str] = {str(k): str(v) for k, v in pack["series_map"].items()}
    imap: dict[str, str] = {str(k): str(v) for k, v in pack["identity_series"].items()}
    pmap: dict[str, str] = {str(k): str(v) for k, v in pack["published_targets"].items()}
    audited_min = float(pack["gate_tolerances"]["coverage_ratio_audited_min"])

    count_rec = _require_series(catalog, smap["count"], "count")
    years = sorted(count_rec.values)
    source_files: dict[str, str] = {}

    def col(sid: str, name: str) -> pd.Series:
        rec = _require_series(catalog, sid, name)
        source_files[name] = f"{sid} ({rec.source_file})"
        return pd.Series({y: rec.values.get(y) for y in years}, dtype=float)

    ind = pd.DataFrame(index=pd.Index(years, name="fy"))
    ind["count"] = col(smap["count"], "count")
    peak_count = float(ind["count"].max())
    if peak_count <= 0:
        raise ValueError("Peak firm count must be > 0")
    ind["coverage_ratio"] = (ind["count"] / peak_count).round(4)
    ind["status"] = ind["coverage_ratio"].map(
        lambda r: "audited" if float(r) >= audited_min else "provisional"
    )

    direct_fields = [
        "sales",
        "total_income",
        "other_income",
        "pbt",
        "finance_cost",
        "depreciation",
        "income_tax",
        "pat",
        "total_assets",
        "net_worth",
        "total_borrowings",
        "current_assets",
        "current_liabilities",
        "inventories",
        "trade_receivables",
        "cash_and_bank",
        "cfo",
        "rd_expense",
        "sales_growth_lfl",
    ]
    for name in direct_fields:
        ind[name] = col(smap[name], name)

    prior_inc = col(smap["prior_ext_income"], "prior_ext_income")
    prior_exp = col(smap["prior_ext_expenses"], "prior_ext_expenses")
    ind["exceptional_items"] = prior_inc - prior_exp
    ind = ind.loc[:, list(INDUSTRY_COLUMNS)]

    identity = pd.DataFrame(index=ind.index)
    identity["total_income"] = ind["total_income"]
    for name in ("change_in_stock", "total_expenses", "total_liabilities", "industrial_sales", "non_fin_services_income"):
        identity[name] = col(imap[name], name)

    published = pd.DataFrame(index=ind.index)
    for name, sid in pmap.items():
        published[name] = col(sid, name)

    return ind, identity, published, source_files


def compute_market_share_hhi(market_share_path: Path) -> pd.DataFrame:
    """Compute annual bounded HHI (0-10,000) from CMIE Marketshare.xlsx."""
    if not market_share_path.is_file():
        return pd.DataFrame(
            columns=["fy", "hhi_lower", "hhi_upper", "panel_coverage_pct", "s_max_pct", "n_firms"]
        )
    panel = read_market_share_panel(market_share_path)
    rows: list[dict[str, Any]] = []
    for fy, grp in panel.groupby("fy", sort=True):
        stats = bounded_hhi(grp["share_pct"].tolist())
        rows.append({"fy": int(str(fy)), **stats, "n_firms": int(len(grp))})
    return pd.DataFrame(rows)


def _compute_data_version(
    pack_id: str,
    pack_hash: str,
    industry: pd.DataFrame,
    published: pd.DataFrame,
    hhi: pd.DataFrame,
) -> str:
    payload = {
        "pack_id": pack_id,
        "pack_hash": pack_hash,
        "industry_csv": industry.to_csv(float_format="%.6f"),
        "published_csv": published.to_csv(float_format="%.6f"),
        "hhi_csv": hhi.to_csv(index=False, float_format="%.6f"),
    }
    digest = hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()[:12]
    return f"{pack_id}_{digest}"


def build_and_publish(
    raw_dir: Path = DEFAULT_RAW_DIR,
    derived_dir: Path = DEFAULT_DERIVED_DIR,
    pack_path: Path = DEFAULT_PACK_PATH,
    unit_fixes_path: Path = DEFAULT_UNIT_FIXES_PATH,
    annual_subdir: str = "Annual Finances",
    market_share_relpath: str = "Market share/Marketshare.xlsx",
) -> PublishResult:
    """Read CMIE workbooks, enforce §8.4 hard gates, and publish versioned Parquet snapshot."""
    pack, pack_hash = load_yaml_spec(pack_path)
    unit_fixes: dict[str, Any] = {}
    if unit_fixes_path.is_file():
        unit_fixes, _ = load_yaml_spec(unit_fixes_path)

    annual_dir = raw_dir / annual_subdir if (raw_dir / annual_subdir).is_dir() else raw_dir
    catalog = read_cmie_directory(annual_dir, family_key="annual_finances", unit_fixes=unit_fixes)
    industry, identity, published, source_files = assemble_frames(catalog, pack)

    # Hard gates MUST pass before touching disk (aborts publish on failure)
    gates = run_identity_gates(
        industry=industry,
        identity_df=identity,
        published_ref=published,
        tolerances=pack["gate_tolerances"],
        raise_on_fail=True,
    )

    hhi = compute_market_share_hhi(raw_dir / market_share_relpath)
    pack_id = str(pack.get("pack_id", "pharma_in"))
    data_version = _compute_data_version(pack_id, pack_hash, industry, published, hhi)

    snapshot_dir = derived_dir / pack_id / data_version
    snapshot_dir.mkdir(parents=True, exist_ok=True)

    ind_path = snapshot_dir / "industry_inputs.parquet"
    pub_path = snapshot_dir / "published_reference.parquet"
    hhi_path = snapshot_dir / "market_share_hhi.parquet"

    industry.reset_index().to_parquet(ind_path, index=False)
    published.reset_index().to_parquet(pub_path, index=False)
    hhi.to_parquet(hhi_path, index=False)

    provisional_years = [int(y) for y, s in industry["status"].items() if s == "provisional"]
    manifest: dict[str, Any] = {
        "data_version": data_version,
        "pack_id": pack_id,
        "pack_spec_hash": pack_hash,
        "published_at_utc": datetime.now(UTC).isoformat(),
        "rows": int(len(industry)),
        "years": [int(y) for y in industry.index],
        "provisional_years": provisional_years,
        "provisional_lock_note": "Provisional years (coverage_ratio < 0.5) must never be used for ratings.",
        "files": {
            "industry_inputs.parquet": _sha256_file(ind_path),
            "published_reference.parquet": _sha256_file(pub_path),
            "market_share_hhi.parquet": _sha256_file(hhi_path),
        },
        "gates": [asdict(g) for g in gates],
        "source_series_map": source_files,
    }
    manifest_path = snapshot_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    latest_path = derived_dir / pack_id / "latest.json"
    latest_path.write_text(
        json.dumps({"data_version": data_version, "snapshot_dir": snapshot_dir.name}, indent=2),
        encoding="utf-8",
    )

    return PublishResult(
        data_version=data_version,
        snapshot_dir=snapshot_dir,
        manifest_path=manifest_path,
        gates=gates,
        rows=int(len(industry)),
        provisional_years=provisional_years,
    )
