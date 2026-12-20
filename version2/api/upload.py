"""Hardened CSV/XLSX upload parser, synonym auto-mapper, and canonical normalizer (M6)."""
from __future__ import annotations

import csv
import io
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import openpyxl  # type: ignore[import-untyped]
import pandas as pd

from version2.api.errors import ApiProblemError
from version2.engine import MONEY_FIELDS, load_yaml_spec

SPECS_DIR = Path(__file__).resolve().parents[1] / "specs"
SYNONYMS_PATH = SPECS_DIR / "synonyms.yaml"

_ALLOWED_EXTENSIONS = frozenset({".csv", ".xlsx"})
_ZIP_MAGIC = b"PK\x03\x04"
_DANGEROUS_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
_NUMERIC_RE = re.compile(r"^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$")
_NORM_RE = re.compile(r"[^a-z0-9]+")
_FY_HEADER_RE = re.compile(r"^(?:fy\s*|mar[-/\s]*|31[-/\s]*mar[-/\s]*)?(\d{2}|\d{4})$", re.IGNORECASE)


def _extract_fy_year(label: str) -> int | None:
    m = _FY_HEADER_RE.match(label.strip())
    if not m:
        return None
    yr = int(m.group(1))
    if yr < 100:
        yr += 2000
    return yr if 1990 <= yr <= 2100 else None


def detect_unit_hint(headers: list[str]) -> str | None:
    """Detect common Indian financial unit hints embedded in header labels."""
    joined = " ".join(headers).lower()
    if re.search(r"\b(crore|crores|cr\.?|inr_crore)\b", joined):
        return "inr_crore"
    if re.search(r"\b(lakh|lakhs|lac|lacs|inr_lakh)\b", joined):
        return "inr_lakh"
    if re.search(r"\b(million|mn\.?|inr_million)\b", joined):
        return "inr_million"
    if re.search(r"\b(thousand|inr_thousand)\b", joined):
        return "inr_thousand"
    return None


def is_likely_transposed(headers: list[str]) -> bool:
    """Return True when columns look like fiscal years (metrics as rows, years as columns)."""
    if len(headers) < 3:
        return False
    fy_hits = sum(1 for h in headers[1:] if _extract_fy_year(h) is not None)
    return fy_hits >= 2 and fy_hits >= (len(headers) - 1) * 0.6


def transpose_table(headers: list[str], rows: list[dict[str, Any]]) -> ParsedTable:
    """Flip a metric-rows × year-columns table into canonical fy-rows × metric-columns."""
    if not headers or not rows:
        return ParsedTable(headers=headers, rows=rows, file_type="transposed")
    label_col = headers[0]
    new_headers = ["fy"]
    metric_keys: list[str] = []
    for r in rows:
        raw_name = str(r.get(label_col) or "").strip()
        if not raw_name:
            continue
        if raw_name not in metric_keys:
            metric_keys.append(raw_name)
    new_headers.extend(metric_keys)

    new_rows: list[dict[str, Any]] = []
    for col in headers[1:]:
        fy = _extract_fy_year(col)
        out_row: dict[str, Any] = {"fy": fy if fy is not None else col}
        for r in rows:
            raw_name = str(r.get(label_col) or "").strip()
            if raw_name:
                out_row[raw_name] = r.get(col)
        new_rows.append(out_row)
    return ParsedTable(headers=new_headers, rows=new_rows, file_type="transposed")


def parse_pasted_text(
    text: str,
    max_bytes: int = 5 * 1024 * 1024,
    max_rows: int = 200,
    max_cols: int = 100,
) -> ParsedTable:
    """Safely parse pasted Excel/Sheets TSV or CSV text using the same injection guards."""
    raw = text.encode("utf-8")
    if len(raw) > max_bytes:
        raise ApiProblemError(
            status=413,
            code="UPLOAD_TOO_LARGE",
            title="Pasted data exceeds size limit",
            detail=f"Maximum allowed size is {max_bytes // (1024 * 1024)} MB.",
        )
    first_line = text.strip().splitlines()[0] if text.strip() else ""
    if "\t" in first_line:
        # Convert TSV to safe CSV bytes for reuse of _parse_csv_bytes
        buf = io.StringIO()
        writer = csv.writer(buf)
        for row in csv.reader(io.StringIO(text.strip()), delimiter="\t"):
            writer.writerow(row)
        raw = buf.getvalue().encode("utf-8")
    return _parse_csv_bytes(raw, max_rows=max_rows, max_cols=max_cols)


@dataclass(frozen=True)
class ParsedTable:
    """Sanitized raw table extracted from an uploaded CSV or XLSX."""

    headers: list[str]
    rows: list[dict[str, Any]]
    file_type: str


def _normalize_header(text: str) -> str:
    return _NORM_RE.sub("_", text.strip().lower()).strip("_")


def _is_safe_number_str(val: str) -> bool:
    return bool(_NUMERIC_RE.match(val.strip().replace(",", "")))


def _check_csv_injection(val: str, is_header: bool) -> None:
    stripped = val.lstrip()
    if not stripped:
        return
    if stripped[0] in _DANGEROUS_PREFIXES:
        if not is_header and stripped[0] in ("+", "-") and _is_safe_number_str(stripped):
            return
        raise ApiProblemError(
            status=400,
            code="FORMULA_INJECTION_BLOCKED",
            title="Formula-like cell blocked",
            detail="Uploaded file contains a formula or spreadsheet-injection prefix.",
        )


def load_synonyms() -> dict[str, list[str]]:
    """Load canonical field synonym table from version2/specs/synonyms.yaml."""
    raw, _ = load_yaml_spec(SYNONYMS_PATH)
    syn = raw.get("synonyms") or {}
    return {str(k): [str(v) for v in vals] for k, vals in syn.items()}


def map_columns(
    headers: list[str],
    synonyms: dict[str, list[str]] | None = None,
) -> list[dict[str, Any]]:
    """Auto-map uploaded column headers to canonical fields using synonyms.yaml."""
    syn_map = synonyms or load_synonyms()
    exact_lookup: dict[str, str] = {}
    for canonical, aliases in syn_map.items():
        exact_lookup[_normalize_header(canonical)] = canonical
        for alias in aliases:
            exact_lookup[_normalize_header(alias)] = canonical

    used: set[str] = set()
    mappings: list[dict[str, Any]] = []
    for raw_header in headers:
        norm = _normalize_header(raw_header)
        canonical_match = exact_lookup.get(norm)
        match_type = "none"
        confidence = 0.0
        if canonical_match and canonical_match not in used:
            match_type = "exact" if norm == _normalize_header(canonical_match) else "synonym"
            confidence = 1.0 if match_type == "exact" else 0.9
            used.add(canonical_match)
        else:
            canonical_match = None
        mappings.append(
            {
                "raw_header": raw_header,
                "canonical_field": canonical_match,
                "match_type": match_type,
                "confidence": confidence,
            }
        )
    return mappings


def _parse_csv_bytes(raw: bytes, max_rows: int, max_cols: int) -> ParsedTable:
    if b"\x00" in raw:
        raise ApiProblemError(
            status=400,
            code="INVALID_FILE_CONTENT",
            title="Invalid CSV content",
            detail="Binary null bytes detected in CSV upload.",
        )
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ApiProblemError(
            status=400,
            code="INVALID_ENCODING",
            title="Unsupported file encoding",
            detail="CSV uploads must be valid UTF-8 text.",
        ) from exc

    reader = csv.reader(io.StringIO(text))
    all_rows = list(reader)
    if not all_rows:
        raise ApiProblemError(
            status=400,
            code="EMPTY_UPLOAD",
            title="Empty file",
            detail="Uploaded CSV contains no rows.",
        )
    headers = [h.strip() for h in all_rows[0]]
    if not headers or len(headers) > max_cols:
        raise ApiProblemError(
            status=400,
            code="UPLOAD_DIMENSIONS_EXCEEDED",
            title="Column limit exceeded",
            detail=f"Upload has {len(headers)} columns (maximum allowed: {max_cols}).",
        )
    for h in headers:
        _check_csv_injection(h, is_header=True)

    body = [r for r in all_rows[1:] if any(cell.strip() for cell in r)]
    if len(body) > max_rows:
        raise ApiProblemError(
            status=400,
            code="UPLOAD_DIMENSIONS_EXCEEDED",
            title="Row limit exceeded",
            detail=f"Upload has {len(body)} rows (maximum allowed: {max_rows}).",
        )

    rows: list[dict[str, Any]] = []
    for raw_row in body:
        row_dict: dict[str, Any] = {}
        for i, h in enumerate(headers):
            cell = raw_row[i].strip() if i < len(raw_row) else ""
            if cell:
                _check_csv_injection(cell, is_header=False)
            row_dict[h] = cell if cell != "" else None
        rows.append(row_dict)
    return ParsedTable(headers=headers, rows=rows, file_type="csv")


def _parse_xlsx_bytes(raw: bytes, max_bytes: int, max_rows: int, max_cols: int) -> ParsedTable:
    if not raw.startswith(_ZIP_MAGIC):
        raise ApiProblemError(
            status=400,
            code="INVALID_FILE_MAGIC",
            title="Invalid XLSX file",
            detail="File content does not match a valid XLSX archive.",
        )
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as zf:
            infos = zf.infolist()
            total_uncompressed = sum(info.file_size for info in infos)
            if total_uncompressed > max_bytes * 4:
                raise ApiProblemError(
                    status=400,
                    code="ARCHIVE_TOO_LARGE",
                    title="Expanded workbook too large",
                    detail="XLSX archive expands beyond safe safety limits.",
                )
            names_low = [info.filename.lower() for info in infos]
            if any("vbaproject.bin" in n for n in names_low):
                raise ApiProblemError(
                    status=400,
                    code="MACROS_NOT_ALLOWED",
                    title="Excel macros rejected",
                    detail="Macro-enabled workbooks are not accepted.",
                )
            if any("externallinks/" in n for n in names_low):
                raise ApiProblemError(
                    status=400,
                    code="EXTERNAL_LINKS_NOT_ALLOWED",
                    title="External links rejected",
                    detail="Workbooks containing external links are not accepted.",
                )
    except zipfile.BadZipFile as exc:
        raise ApiProblemError(
            status=400,
            code="INVALID_FILE_MAGIC",
            title="Corrupt XLSX file",
            detail="Uploaded XLSX could not be opened safely.",
        ) from exc

    # Pass 1: reject any Excel formula cells
    wb_formulas = openpyxl.load_workbook(io.BytesIO(raw), data_only=False, read_only=True)
    try:
        ws_f = wb_formulas.active
        for r_idx, row in enumerate(ws_f.iter_rows(values_only=True)):
            if r_idx > max_rows:
                raise ApiProblemError(
                    status=400,
                    code="UPLOAD_DIMENSIONS_EXCEEDED",
                    title="Row limit exceeded",
                    detail=f"Workbook exceeds maximum allowed rows ({max_rows}).",
                )
            if len(row) > max_cols:
                raise ApiProblemError(
                    status=400,
                    code="UPLOAD_DIMENSIONS_EXCEEDED",
                    title="Column limit exceeded",
                    detail=f"Workbook exceeds maximum allowed columns ({max_cols}).",
                )
            for cell in row:
                if isinstance(cell, str) and cell.lstrip().startswith("="):
                    raise ApiProblemError(
                        status=400,
                        code="FORMULA_NOT_ALLOWED",
                        title="Excel formulas rejected",
                        detail="Please paste static values (no formulas) before uploading.",
                    )
    finally:
        wb_formulas.close()

    # Pass 2: read static values
    wb_vals = openpyxl.load_workbook(io.BytesIO(raw), data_only=True, read_only=True)
    try:
        ws = wb_vals.active
        raw_rows = list(ws.iter_rows(values_only=True))
    finally:
        wb_vals.close()

    if not raw_rows:
        raise ApiProblemError(
            status=400,
            code="EMPTY_UPLOAD",
            title="Empty workbook",
            detail="Uploaded XLSX contains no rows.",
        )
    headers = [str(h).strip() if h is not None else "" for h in raw_rows[0]]
    headers = [h for h in headers if h]
    rows: list[dict[str, Any]] = []
    for raw_row in raw_rows[1:]:
        if all(c is None or str(c).strip() == "" for c in raw_row):
            continue
        row_dict: dict[str, Any] = {}
        for i, h in enumerate(headers):
            val = raw_row[i] if i < len(raw_row) else None
            row_dict[h] = val if val != "" else None
        rows.append(row_dict)
    return ParsedTable(headers=headers, rows=rows, file_type="xlsx")


def parse_upload_bytes(
    filename: str,
    raw: bytes,
    max_bytes: int = 5 * 1024 * 1024,
    max_rows: int = 200,
    max_cols: int = 100,
) -> ParsedTable:
    """Safely validate and parse uploaded CSV or XLSX bytes into headers + rows."""
    if len(raw) > max_bytes:
        raise ApiProblemError(
            status=413,
            code="UPLOAD_TOO_LARGE",
            title="Upload exceeds size limit",
            detail=f"Maximum allowed file size is {max_bytes // (1024 * 1024)} MB.",
        )
    ext = Path(filename or "").suffix.lower()
    if ext not in _ALLOWED_EXTENSIONS:
        raise ApiProblemError(
            status=400,
            code="UNSUPPORTED_FILE_TYPE",
            title="Unsupported file type",
            detail="Only .csv and .xlsx files are accepted (macro-enabled .xlsm is rejected).",
        )
    if ext == ".csv":
        return _parse_csv_bytes(raw, max_rows=max_rows, max_cols=max_cols)
    return _parse_xlsx_bytes(raw, max_bytes=max_bytes, max_rows=max_rows, max_cols=max_cols)


def build_canonical_frame(
    rows: list[dict[str, Any]],
    column_map: dict[str, str],
) -> tuple[pd.DataFrame, set[str]]:
    """Apply user-confirmed column mapping and produce canonical DataFrame indexed by `fy`."""
    if not rows:
        raise ApiProblemError(
            status=400,
            code="EMPTY_ROWS",
            title="No data rows provided",
            detail="At least one fiscal year row is required.",
        )
    remapped: list[dict[str, Any]] = []
    for row in rows:
        out: dict[str, Any] = {}
        for raw_col, canonical in column_map.items():
            if not canonical or raw_col not in row:
                continue
            val = row[raw_col]
            if isinstance(val, str):
                cleaned = val.strip().replace(",", "")
                out[canonical] = cleaned if cleaned != "" else None
            else:
                out[canonical] = val
        remapped.append(out)

    df = pd.DataFrame(remapped)
    if "fy" not in df.columns:
        raise ApiProblemError(
            status=400,
            code="FY_COLUMN_MISSING",
            title="Fiscal year column missing",
            detail="Map one column to canonical field 'fy'.",
        )
    df["fy"] = pd.to_numeric(df["fy"], errors="coerce")
    if df["fy"].isna().any():
        raise ApiProblemError(
            status=400,
            code="INVALID_FY",
            title="Invalid fiscal year value",
            detail="Every row must have a numeric fiscal year end (e.g. 2025).",
        )
    df["fy"] = df["fy"].astype(int)
    df = df.set_index("fy")

    money_set = set(MONEY_FIELDS)
    for col in list(df.columns):
        if col in money_set:
            df[col] = pd.to_numeric(df[col], errors="coerce")

    have_fields = {
        str(col) for col in df.columns if col in money_set and not df[col].isna().all()
    }
    return df, have_fields
