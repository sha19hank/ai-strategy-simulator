"""Series-ID-keyed CMIE Excel reader (never keys by workbook filename)."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]
import pandas as pd


@dataclass(frozen=True)
class SeriesRecord:
    """Single annual CMIE series extracted from a workbook."""

    series_id: str
    description: str
    weight: str
    frequency: str
    unit: str
    region: str
    source_file: str
    universe_key: str
    family_key: str
    values: dict[int, float | None]


def _parse_fy_label(raw: Any) -> int | None:
    text = str(raw).strip() if raw is not None else ""
    if text.startswith("31-Mar-") and len(text) == 11 and text[-4:].isdigit():
        return int(text[-4:])
    return None


def _parse_numeric(raw: Any) -> float | None:
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    text = str(raw).strip()
    if text in ("", "NA", "N.A.", "-", "--"):
        return None
    try:
        return float(text)
    except ValueError:
        return None


def _infer_universe_key(description: str) -> str:
    low = description.lower()
    if "audited corporate sector" in low:
        return "audited_corporate_sector_aggregate"
    if "forecast" in low:
        return "forecast"
    return "other"


def _values_match(a: dict[int, float | None], b: dict[int, float | None], tol: float = 1e-6) -> bool:
    for fy in sorted(set(a) | set(b)):
        va, vb = a.get(fy), b.get(fy)
        if va is None and vb is None:
            continue
        if va is None or vb is None:
            return False
        if abs(va - vb) > tol:
            return False
    return True


def apply_unit_overrides(
    catalog: dict[str, SeriesRecord],
    unit_fixes: dict[str, Any],
) -> dict[str, SeriesRecord]:
    """Apply explicit series-ID unit overrides/multipliers from unit_fixes.yaml."""
    overrides: dict[str, Any] = unit_fixes.get("overrides") or {}
    if not overrides:
        return catalog
    out = dict(catalog)
    for sid, rule in overrides.items():
        sid_str = str(sid)
        if sid_str not in out:
            continue
        rec = out[sid_str]
        new_unit = str(rule.get("unit", rec.unit))
        mult = float(rule.get("multiplier", 1.0))
        new_vals = {fy: (v * mult if v is not None else None) for fy, v in rec.values.items()}
        out[sid_str] = SeriesRecord(
            series_id=rec.series_id,
            description=rec.description,
            weight=rec.weight,
            frequency=rec.frequency,
            unit=new_unit,
            region=rec.region,
            source_file=rec.source_file,
            universe_key=rec.universe_key,
            family_key=rec.family_key,
            values=new_vals,
        )
    return out


def read_cmie_workbook(
    path: Path,
    family_key: str = "annual_finances",
    universe_override: str | None = None,
) -> list[SeriesRecord]:
    """Read all numeric-ID annual series from a single CMIE `.xlsx` workbook."""
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    try:
        ws = wb.active
        rows = list(ws.iter_rows(min_row=1, values_only=True))
    finally:
        wb.close()

    if len(rows) < 8:
        return []

    ids_row = rows[1]
    desc_row = rows[2]
    weight_row = rows[3]
    freq_row = rows[4]
    unit_row = rows[5]
    region_row = rows[6]

    data_rows: list[tuple[int, tuple[Any, ...]]] = []
    for row in rows[7:]:
        fy = _parse_fy_label(row[0] if row else None)
        if fy is not None:
            data_rows.append((fy, row))

    records: list[SeriesRecord] = []
    for col_idx in range(1, len(ids_row)):
        raw_id = ids_row[col_idx]
        sid = str(raw_id).strip() if raw_id is not None else ""
        if not sid.isdigit():
            continue
        desc = str(desc_row[col_idx]).strip() if col_idx < len(desc_row) and desc_row[col_idx] is not None else ""
        weight = str(weight_row[col_idx]).strip() if col_idx < len(weight_row) and weight_row[col_idx] is not None else ""
        freq = str(freq_row[col_idx]).strip() if col_idx < len(freq_row) and freq_row[col_idx] is not None else ""
        unit = str(unit_row[col_idx]).strip() if col_idx < len(unit_row) and unit_row[col_idx] is not None else ""
        region = str(region_row[col_idx]).strip() if col_idx < len(region_row) and region_row[col_idx] is not None else ""
        values = {
            fy: _parse_numeric(row[col_idx] if col_idx < len(row) else None)
            for fy, row in data_rows
        }
        records.append(
            SeriesRecord(
                series_id=sid,
                description=desc,
                weight=weight,
                frequency=freq,
                unit=unit,
                region=region,
                source_file=path.name,
                universe_key=universe_override or _infer_universe_key(desc),
                family_key=family_key,
                values=values,
            )
        )
    return records


def read_cmie_directory(
    directory: Path,
    family_key: str = "annual_finances",
    unit_fixes: dict[str, Any] | None = None,
) -> dict[str, SeriesRecord]:
    """Scan all `.xlsx` files in `directory` and index series strictly by numeric ID.

    Raises ValueError if the same numeric ID appears in multiple files with conflicting values.
    """
    if not directory.is_dir():
        raise FileNotFoundError(f"CMIE directory not found: {directory}")

    catalog: dict[str, SeriesRecord] = {}
    for xlsx in sorted(directory.glob("*.xlsx")):
        if xlsx.name.startswith("~$"):
            continue
        for rec in read_cmie_workbook(xlsx, family_key=family_key):
            if rec.series_id in catalog:
                existing = catalog[rec.series_id]
                if not _values_match(existing.values, rec.values):
                    raise ValueError(
                        f"Conflicting values for CMIE series ID {rec.series_id} "
                        f"between '{existing.source_file}' and '{rec.source_file}'"
                    )
                continue
            catalog[rec.series_id] = rec

    if unit_fixes:
        catalog = apply_unit_overrides(catalog, unit_fixes)
    return catalog


def read_market_share_panel(path: Path) -> pd.DataFrame:
    """Read CMIE Marketshare.xlsx into a long DataFrame: [fy, series_id, entity_name, share_pct]."""
    records = read_cmie_workbook(
        path,
        family_key="market_share",
        universe_override="market_share_panel",
    )
    rows: list[dict[str, Any]] = []
    for rec in records:
        if rec.unit.lower() not in ("per cent", "percent", "%"):
            continue
        for fy, val in sorted(rec.values.items()):
            if val is not None:
                rows.append(
                    {
                        "fy": fy,
                        "series_id": rec.series_id,
                        "entity_name": rec.description,
                        "share_pct": val,
                    }
                )
    return pd.DataFrame(rows, columns=["fy", "series_id", "entity_name", "share_pct"])
