"""Data Lab routes: hardened inspect, synonym mapper, unlock advisor, validation, Ephemeral session."""
from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, File, Request, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from version2.api.display import sanitize_json
from version2.api.errors import ApiProblemError
from version2.api.upload import (
    build_canonical_frame,
    detect_unit_hint,
    is_likely_transposed,
    map_columns,
    parse_pasted_text,
    parse_upload_bytes,
    transpose_table,
)
from version2.engine import advise, load_rating_spec, to_rs_million, validate_upload

router = APIRouter()

_ALLOWED_BASIS = frozenset({"standalone", "consolidated"})
_ALLOWED_STATUS = frozenset({"audited", "unaudited", "provisional"})
_ALLOWED_SEGMENTS = frozenset(
    {
        "formulations_domestic",
        "formulations_export",
        "api",
        "cdmo_cro",
        "biologics",
        "mixed",
    }
)


class MapRequest(BaseModel):
    """Browser header-only dry-run mapping request."""

    headers: list[str] = Field(min_length=1, max_length=100)


class AdviseRequest(BaseModel):
    """Evidence-unlock advisor request."""

    have_fields: list[str] = Field(default_factory=list)
    n_years: int = Field(ge=0, le=50)


class InspectTextRequest(BaseModel):
    """Pasted CSV/TSV text from Excel or Google Sheets."""

    text: str = Field(min_length=3)


class TransposeRequest(BaseModel):
    """Flip metric-rows × year-columns table into fy-rows × metric-columns."""

    headers: list[str] = Field(min_length=2, max_length=100)
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=200)


class ValidateRequest(BaseModel):
    """Normalized validation + Ephemeral session creation request."""

    rows: list[dict[str, Any]] = Field(min_length=1, max_length=200)
    column_map: dict[str, str]
    unit: str
    basis: str = "standalone"
    statement_status: str = "audited"
    segment: str | None = None
    company_name: str | None = None


@router.post("/v1/data-lab/map", tags=["data-lab"])
def data_lab_map(body: MapRequest) -> JSONResponse:
    """Auto-map column headers to canonical fields using synonyms.yaml (never logs headers)."""
    return JSONResponse(content={"mappings": map_columns(body.headers)})


@router.post("/v1/data-lab/advise", tags=["data-lab"])
def data_lab_advise(body: AdviseRequest) -> JSONResponse:
    """Return unlocked indicators, rateable pillars, completeness, and next best fields."""
    spec = load_rating_spec()
    res = advise(set(body.have_fields), int(body.n_years), spec=spec)
    return JSONResponse(content=sanitize_json(res))


def _build_inspect_payload(file_type: str, headers: list[str], rows: list[dict[str, Any]]) -> dict[str, Any]:
    mappings = map_columns(headers)
    mapped_fields = {
        str(m["canonical_field"])
        for m in mappings
        if m["canonical_field"] and m["canonical_field"] != "fy"
    }
    adv = advise(mapped_fields, len(rows), spec=load_rating_spec())
    return {
        "file_type": file_type,
        "row_count": len(rows),
        "headers": headers,
        "mappings": mappings,
        "rows": rows,
        "advisor": adv,
        "suggested_unit": detect_unit_hint(headers),
        "likely_transposed": is_likely_transposed(headers),
    }


@router.post("/v1/data-lab/inspect", tags=["data-lab"])
async def data_lab_inspect(request: Request, file: Annotated[UploadFile, File()]) -> JSONResponse:
    """Parse uploaded CSV/XLSX safely (no macros/formulas/injection) and propose column map."""
    settings = request.app.state.settings
    raw = await file.read()
    parsed = parse_upload_bytes(
        filename=file.filename or "",
        raw=raw,
        max_bytes=settings.max_upload_bytes,
        max_rows=settings.max_upload_rows,
        max_cols=settings.max_upload_cols,
    )
    return JSONResponse(content=sanitize_json(_build_inspect_payload(parsed.file_type, parsed.headers, parsed.rows)))


@router.post("/v1/data-lab/inspect-text", tags=["data-lab"])
def data_lab_inspect_text(body: InspectTextRequest, request: Request) -> JSONResponse:
    """Parse pasted Excel/Sheets TSV or CSV text with the same hardened security guards."""
    settings = request.app.state.settings
    parsed = parse_pasted_text(
        body.text,
        max_bytes=settings.max_upload_bytes,
        max_rows=settings.max_upload_rows,
        max_cols=settings.max_upload_cols,
    )
    return JSONResponse(content=sanitize_json(_build_inspect_payload("pasted", parsed.headers, parsed.rows)))


@router.post("/v1/data-lab/transpose", tags=["data-lab"])
def data_lab_transpose(body: TransposeRequest) -> JSONResponse:
    """Flip a transposed table (metrics as rows, fiscal years as columns) into standard shape."""
    flipped = transpose_table(body.headers, body.rows)
    return JSONResponse(content=sanitize_json(_build_inspect_payload(flipped.file_type, flipped.headers, flipped.rows)))


@router.post("/v1/data-lab/validate", tags=["data-lab"])
def data_lab_validate(body: ValidateRequest, request: Request) -> JSONResponse:
    """Convert units, run validate_upload(), and store valid uploads in Ephemeral memory only."""
    if body.basis not in _ALLOWED_BASIS:
        raise ApiProblemError(
            status=400,
            code="INVALID_BASIS",
            title="Invalid accounting basis",
            detail=f"Basis must be one of: {sorted(_ALLOWED_BASIS)}.",
        )
    if body.statement_status not in _ALLOWED_STATUS:
        raise ApiProblemError(
            status=400,
            code="INVALID_STATEMENT_STATUS",
            title="Invalid statement status",
            detail=f"Status must be one of: {sorted(_ALLOWED_STATUS)}.",
        )
    if body.segment is not None and body.segment not in _ALLOWED_SEGMENTS:
        raise ApiProblemError(
            status=400,
            code="INVALID_SEGMENT",
            title="Invalid pharma segment",
            detail=f"Segment must be one of: {sorted(_ALLOWED_SEGMENTS)}.",
        )

    df_raw, have_fields = build_canonical_frame(body.rows, body.column_map)
    try:
        df_mn = to_rs_million(df_raw, body.unit)
    except ValueError as exc:
        raise ApiProblemError(
            status=400,
            code="UNSUPPORTED_UNIT",
            title="Unsupported unit",
            detail=str(exc),
        ) from exc

    issues = validate_upload(df_mn)
    issue_dicts = [
        {"level": iss.level, "code": iss.code, "msg": iss.msg, "fy": iss.fy} for iss in issues
    ]
    has_errors = any(iss.level == "error" for iss in issues)
    n_years = int(len(df_mn.index.unique()))
    adv = advise(have_fields, n_years, spec=load_rating_spec())

    session_id: str | None = None
    ttl_seconds: int | None = None
    if not has_errors:
        store = request.app.state.ephemeral_store
        # Store normalized canonical payload strictly in RAM (zero disk/DB spill)
        records = [
            {"fy": int(fy), **{str(k): v for k, v in row.items()}}
            for fy, row in df_mn.iterrows()
        ]
        sess = store.create(
            {
                "mode": "ephemeral",
                "company_name": body.company_name,
                "basis": body.basis,
                "statement_status": body.statement_status,
                "segment": body.segment,
                "unit_internal": "inr_million",
                "rows": sanitize_json(records),
            }
        )
        session_id = sess.session_id
        ttl_seconds = request.app.state.settings.ephemeral_ttl_seconds

    return JSONResponse(
        content=sanitize_json(
            {
                "valid": not has_errors,
                "error_count": sum(1 for i in issues if i.level == "error"),
                "warn_count": sum(1 for i in issues if i.level == "warn"),
                "issues": issue_dicts,
                "advisor": adv,
                "normalized_rows": [
                    {"fy": int(fy), **{str(k): v for k, v in row.items()}}
                    for fy, row in df_mn.sort_index().iterrows()
                ],
                "session_id": session_id,
                "privacy_mode": "ephemeral",
                "ttl_seconds": ttl_seconds,
            }
        )
    )


@router.delete("/v1/sessions/{session_id}", tags=["sessions"])
def delete_ephemeral_session(session_id: str, request: Request) -> JSONResponse:
    """Immediately wipe an Ephemeral session from memory."""
    deleted = request.app.state.ephemeral_store.delete(session_id)
    if not deleted:
        raise ApiProblemError(
            status=404,
            code="SESSION_NOT_FOUND",
            title="Session not found",
            detail="Session does not exist or has already expired.",
        )
    return JSONResponse(content={"deleted": True, "session_id": session_id})
