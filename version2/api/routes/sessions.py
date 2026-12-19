"""Session rating, DemoPharma loader, and CSV/HTML report export routes (M7)."""
from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import APIRouter, Query, Request
from fastapi.responses import HTMLResponse, JSONResponse, PlainTextResponse
from pydantic import BaseModel, Field

from version2.api.display import sanitize_json
from version2.api.errors import ApiProblemError
from version2.api.reports import render_rating_csv, render_rating_html
from version2.benchmarks import IndustryBenchmarkProvider
from version2.engine import (
    compute_metrics,
    generate_insights,
    load_rating_spec,
    load_yaml_spec,
    rate_company,
    relative_dupont,
    two_level_attribution,
)

V2_ROOT = Path(__file__).resolve().parents[2]
REF_KIT_DIR = V2_ROOT / "reference_kit"
PACK_PATH = V2_ROOT / "specs" / "industry_packs" / "pharma_in.yaml"

router = APIRouter()


class RateSessionRequest(BaseModel):
    """Company rating request against an active Ephemeral session."""

    fy: int = Field(ge=2000, le=2100)
    y0: int | None = Field(default=None, ge=2000, le=2100)


def _get_session_or_404(request: Request, session_id: str) -> dict[str, Any]:
    sess = request.app.state.ephemeral_store.get(session_id)
    if sess is None:
        raise ApiProblemError(
            status=404,
            code="SESSION_NOT_FOUND",
            title="Session not found",
            detail="Ephemeral session does not exist or has expired.",
        )
    return dict(sess.payload)


def _company_df(payload: dict[str, Any]) -> pd.DataFrame:
    df = pd.DataFrame(payload["rows"])
    df["fy"] = df["fy"].astype(int)
    return df.set_index("fy").sort_index()


def _compute_full_rating(
    request: Request,
    session_id: str,
    fy: int,
    y0: int | None = None,
) -> tuple[dict[str, Any], str, list[str]]:
    payload = _get_session_or_404(request, session_id)
    company = _company_df(payload)
    if fy not in company.index:
        raise ApiProblemError(
            status=404,
            code="FY_NOT_FOUND",
            title="Fiscal year not in session",
            detail=f"Fiscal year {fy} is not present in this upload.",
        )

    repo = request.app.state.benchmark_repo
    industry = repo.get_industry_inputs()
    if fy not in industry.index:
        raise ApiProblemError(
            status=404,
            code="BENCHMARK_FY_NOT_FOUND",
            title="Benchmark fiscal year unavailable",
            detail=f"No industry benchmark exists for FY{fy}.",
        )

    spec = load_rating_spec()
    provider = IndustryBenchmarkProvider(repo=repo, spec=spec)
    bench, _ = provider.resolve(fy=fy, company_index=company.index)

    rating = rate_company(
        company=company,
        benchmark=bench,
        fy=fy,
        segment=payload.get("segment"),
        user_statement_status=payload.get("statement_status", "audited"),
        spec=spec,
    )
    rating["privacy_mode"] = str(payload.get("mode", "ephemeral"))
    insights = [ins.model_dump() for ins in generate_insights(rating)]

    # Relative DuPont & two-level attribution (closing basis, strictly positive values only)
    mc_auto = compute_metrics(company, basis="auto", coverage=industry["count"].reindex(company.index))
    mi_auto = compute_metrics(industry, basis="auto", coverage=industry["count"])
    rel_dupont: dict[str, float] | None = None
    if (
        float(mc_auto.loc[fy, "roe"]) > 0
        and float(mi_auto.loc[fy, "roe"]) > 0
        and all(float(mc_auto.loc[fy, f]) > 0 and float(mi_auto.loc[fy, f]) > 0 for f in ("at", "pm", "em"))
    ):
        rel_dupont = relative_dupont(mc_auto.loc[fy], mi_auto.loc[fy])

    mc_close = compute_metrics(company, basis="closing")
    mi_close = compute_metrics(industry, basis="closing")
    two_level: dict[str, Any] | None = None
    chosen_y0 = y0 if y0 is not None else min(int(y) for y in company.index if int(y) < fy) if any(int(y) < fy for y in company.index) else None
    if (
        chosen_y0 is not None
        and chosen_y0 < fy
        and chosen_y0 in mc_close.index
        and chosen_y0 in mi_close.index
        and float(mc_close.loc[chosen_y0, "roe"]) > 0
        and float(mc_close.loc[fy, "roe"]) > 0
        and all(
            float(mc_close.loc[yr, f]) > 0 and float(mi_close.loc[yr, f]) > 0
            for yr in (chosen_y0, fy)
            for f in ("at", "pm", "em")
        )
    ):
        tbl = two_level_attribution(mc_close, mi_close, chosen_y0, fy)
        two_level = {
            "y0": int(chosen_y0),
            "y1": int(fy),
            "rows": [
                {
                    "factor": str(idx),
                    "industry_pp": float(r["industry_pp"]),
                    "specific_pp": float(r["specific_pp"]),
                    "total_pp": float(r["total_pp"]),
                }
                for idx, r in tbl.iterrows()
            ],
        }

    pack, _ = load_yaml_spec(PACK_PATH)
    caveats = [str(c) for c in (pack.get("caveats") or [])]
    company_name = str(payload.get("company_name") or "Uploaded Company")

    result = sanitize_json(
        {
            "session_id": session_id,
            "company_name": company_name,
            "available_fys": [int(y) for y in sorted(company.index)],
            "segment": payload.get("segment"),
            "statement_status": payload.get("statement_status", "audited"),
            "accounting_basis": payload.get("basis", "standalone"),
            "rating": rating,
            "insights": insights,
            "relative_dupont": rel_dupont,
            "two_level_attribution": two_level,
            "caveats": caveats,
        }
    )
    return result, company_name, caveats


@router.post("/v1/sessions/demo", tags=["sessions"])
def create_demo_session(request: Request) -> JSONResponse:
    """Load the synthetic DemoPharma fixture into an Ephemeral session for instant testing."""
    demo_path = REF_KIT_DIR / "sample_company_DemoPharma.csv"
    df = pd.read_csv(demo_path)
    records = df.where(pd.notna(df), None).to_dict(orient="records")
    store = request.app.state.ephemeral_store
    sess = store.create(
        {
            "mode": "ephemeral",
            "company_name": "DemoPharma (synthetic)",
            "basis": "standalone",
            "statement_status": "audited",
            "segment": "api",
            "unit_internal": "inr_million",
            "rows": sanitize_json(records),
        }
    )
    fys = sorted(int(r["fy"]) for r in records)
    return JSONResponse(
        content={
            "session_id": sess.session_id,
            "company_name": "DemoPharma (synthetic)",
            "available_fys": fys,
            "privacy_mode": "ephemeral",
            "ttl_seconds": request.app.state.settings.ephemeral_ttl_seconds,
        }
    )


@router.get("/v1/sessions/{session_id}", tags=["sessions"])
def get_session_meta(session_id: str, request: Request) -> JSONResponse:
    """Return non-sensitive session metadata (available fiscal years & context)."""
    payload = _get_session_or_404(request, session_id)
    fys = sorted(int(r["fy"]) for r in payload["rows"])
    return JSONResponse(
        content={
            "session_id": session_id,
            "company_name": payload.get("company_name") or "Uploaded Company",
            "available_fys": fys,
            "basis": payload.get("basis", "standalone"),
            "statement_status": payload.get("statement_status", "audited"),
            "segment": payload.get("segment"),
            "privacy_mode": payload.get("mode", "ephemeral"),
        }
    )


@router.post("/v1/sessions/{session_id}/rate", tags=["sessions"])
def rate_session_company(
    session_id: str,
    body: RateSessionRequest,
    request: Request,
) -> JSONResponse:
    """Rate an Ephemeral company session against the active industry benchmark."""
    result, _, _ = _compute_full_rating(request, session_id, fy=body.fy, y0=body.y0)
    return JSONResponse(content=result)


@router.get("/v1/sessions/{session_id}/report.csv", tags=["reports"])
def download_report_csv(
    session_id: str,
    request: Request,
    fy: int = Query(default=2025, ge=2000, le=2100),
) -> PlainTextResponse:
    """Download rating indicator breakdown + provenance as CSV."""
    result, company_name, _ = _compute_full_rating(request, session_id, fy=fy)
    csv_text = render_rating_csv(result["rating"], company_name)
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="rating_fy{fy}.csv"'},
    )


@router.get("/v1/sessions/{session_id}/report.html", tags=["reports"])
def download_report_html(
    session_id: str,
    request: Request,
    fy: int = Query(default=2025, ge=2000, le=2100),
    y0: int | None = Query(default=None, ge=2000, le=2100),
) -> HTMLResponse:
    """Render printable HTML report (Save as PDF via browser print)."""
    result, company_name, caveats = _compute_full_rating(request, session_id, fy=fy, y0=y0)
    html_doc = render_rating_html(result, company_name, caveats)
    return HTMLResponse(content=html_doc)
