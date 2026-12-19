"""M6 Data Lab tests: round-trip units, validation issues, malicious files, and zero log leaks."""
from __future__ import annotations

import io
import logging
import sys
import zipfile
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

KIT_DIR = Path(__file__).resolve().parents[2] / "reference_kit"


def _settings(max_bytes: int = 5 * 1024 * 1024) -> Settings:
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
        max_upload_bytes=max_bytes,
    )


def _client(max_bytes: int = 5 * 1024 * 1024) -> TestClient:
    return TestClient(create_app(settings=_settings(max_bytes=max_bytes)))


def test_map_and_advise_routes() -> None:
    c = _client()
    r = c.post(
        "/v1/data-lab/map",
        json={"headers": ["Fiscal Year", "Net Sales", "Profit After Tax", "Total Assets", "Shareholders Funds"]},
    )
    assert r.status_code == 200
    mapped = {m["raw_header"]: m["canonical_field"] for m in r.json()["mappings"]}
    assert mapped == {
        "Fiscal Year": "fy",
        "Net Sales": "sales",
        "Profit After Tax": "pat",
        "Total Assets": "total_assets",
        "Shareholders Funds": "net_worth",
    }

    adv = c.post(
        "/v1/data-lab/advise",
        json={"have_fields": ["sales", "pat", "total_assets", "net_worth"], "n_years": 3},
    )
    assert adv.status_code == 200
    assert adv.json()["overall_rateable"] is True
    assert adv.json()["next_best_fields"][0] in ("pbt", "finance_cost")


def test_unit_round_trip_crore_lakh_rupee() -> None:
    c = _client()
    demo = pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv")
    base_sales_2025 = float(demo.loc[demo["fy"] == 2025, "sales"].iloc[0])

    for unit, divisor in (("inr_million", 1.0), ("inr_crore", 10.0), ("inr_lakh", 0.1), ("inr", 1e-6)):
        rows = demo[["fy", "sales", "pat", "total_assets", "net_worth"]].copy()
        for col in ("sales", "pat", "total_assets", "net_worth"):
            rows[col] = rows[col] / divisor
        cmap = {col: col for col in rows.columns}
        resp = c.post(
            "/v1/data-lab/validate",
            json={
                "rows": rows.to_dict(orient="records"),
                "column_map": cmap,
                "unit": unit,
                "basis": "standalone",
                "statement_status": "audited",
                "segment": "api",
            },
        )
        assert resp.status_code == 200, unit
        body = resp.json()
        assert body["valid"] is True
        assert body["session_id"] is not None
        r25 = next(r for r in body["normalized_rows"] if r["fy"] == 2025)
        assert r25["sales"] == pytest.approx(base_sales_2025, rel=1e-6)
        # Clean up ephemeral session
        del_r = c.delete(f"/v1/sessions/{body['session_id']}")
        assert del_r.status_code == 200 and del_r.json()["deleted"] is True
        assert c.delete(f"/v1/sessions/{body['session_id']}").status_code == 404


def test_usd_refused_and_validation_errors_block_session() -> None:
    c = _client()
    demo = pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv")
    cmap = {col: col for col in ("fy", "sales", "pat", "total_assets", "net_worth", "pbt", "income_tax")}

    # USD refused without FX
    usd = c.post(
        "/v1/data-lab/validate",
        json={"rows": demo[list(cmap)].to_dict(orient="records"), "column_map": cmap, "unit": "usd_million"},
    )
    assert usd.status_code == 400
    assert usd.json()["code"] == "UNSUPPORTED_UNIT"

    # UNIT_JUMP, NW_GT_ASSETS, DUP_FY, PBT_TAX_PAT all caught
    bad = demo[list(cmap)].copy()
    bad.loc[bad["fy"] == 2023, "sales"] *= 1000
    bad.loc[bad["fy"] == 2024, "net_worth"] = bad.loc[bad["fy"] == 2024, "total_assets"] * 2
    bad.loc[bad["fy"] == 2025, "pbt"] = bad.loc[bad["fy"] == 2025, "pat"] * 2.5
    bad = pd.concat([bad, bad.iloc[-1:]], ignore_index=True)

    res = c.post(
        "/v1/data-lab/validate",
        json={"rows": bad.to_dict(orient="records"), "column_map": cmap, "unit": "inr_million"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["valid"] is False
    assert body["session_id"] is None
    codes = {i["code"] for i in body["issues"]}
    assert {"UNIT_JUMP", "NW_GT_ASSETS", "DUP_FY", "PBT_TAX_PAT"} <= codes


def test_inspect_accepts_clean_csv_and_xlsx_and_never_logs_user_data(
    caplog: pytest.LogCaptureFixture,
) -> None:
    c = _client()
    csv_bytes = (
        b"FY,Net Sales,PAT,Total Assets,Net Worth\n"
        b"2023,1000,100,1500,900\n"
        b"2024,1150,120,1650,1020\n"
        b"2025,1300,-25,1800,995\n"  # negative number MUST be allowed!
    )

    with caplog.at_level(logging.INFO, logger="v2.api"):
        r_csv = c.post(
            "/v1/data-lab/inspect",
            files={"file": ("SECRET_CORP_FY25.csv", csv_bytes, "text/csv")},
        )
        assert r_csv.status_code == 200
        assert r_csv.json()["row_count"] == 3

        # Also validate with a sentinel company name
        cmap = {m["raw_header"]: m["canonical_field"] for m in r_csv.json()["mappings"]}
        r_val = c.post(
            "/v1/data-lab/validate",
            json={
                "rows": r_csv.json()["rows"],
                "column_map": cmap,
                "unit": "inr_crore",
                "company_name": "TOP_SECRET_LABS_LTD",
            },
        )
        assert r_val.status_code == 200

    logs = "\n".join(rec.getMessage() for rec in caplog.records)
    for sentinel in ("SECRET_CORP_FY25.csv", "TOP_SECRET_LABS_LTD", "Net Sales", "1300", "995"):
        assert sentinel not in logs

    # Clean XLSX accepted
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["fy", "sales", "pat", "total_assets", "net_worth"])
    ws.append([2024, 1000, 100, 1500, 900])
    ws.append([2025, 1100, 120, 1600, 1000])
    buf = io.BytesIO()
    wb.save(buf)
    r_xlsx = c.post(
        "/v1/data-lab/inspect",
        files={"file": ("clean.xlsx", buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert r_xlsx.status_code == 200
    assert r_xlsx.json()["file_type"] == "xlsx" and r_xlsx.json()["row_count"] == 2


def test_malicious_uploads_rejected() -> None:
    c_small = _client(max_bytes=128)
    big = c_small.post(
        "/v1/data-lab/inspect",
        files={"file": ("big.csv", b"a,b\n" + b"1,2\n" * 100, "text/csv")},
    )
    assert big.status_code == 413 and big.json()["code"] == "UPLOAD_TOO_LARGE"

    c = _client()
    # Disallowed macro extension
    xlsm = c.post("/v1/data-lab/inspect", files={"file": ("evil.xlsm", b"PK\x03\x04", "application/octet-stream")})
    assert xlsm.status_code == 400 and xlsm.json()["code"] == "UNSUPPORTED_FILE_TYPE"

    # CSV formula injection
    csv_inj = c.post(
        "/v1/data-lab/inspect",
        files={"file": ("inj.csv", b"fy,sales\n2025,=cmd|'/C calc'!A0\n", "text/csv")},
    )
    assert csv_inj.status_code == 400 and csv_inj.json()["code"] == "FORMULA_INJECTION_BLOCKED"

    # Binary null bytes disguised as CSV
    bin_csv = c.post("/v1/data-lab/inspect", files={"file": ("bin.csv", b"fy\x00sales", "text/csv")})
    assert bin_csv.status_code == 400 and bin_csv.json()["code"] == "INVALID_FILE_CONTENT"

    # Disguised non-zip XLSX
    fake_xlsx = c.post("/v1/data-lab/inspect", files={"file": ("fake.xlsx", b"not a zip", "application/octet-stream")})
    assert fake_xlsx.status_code == 400 and fake_xlsx.json()["code"] == "INVALID_FILE_MAGIC"

    # Macro vbaProject.bin inside XLSX zip
    macro_buf = io.BytesIO()
    with zipfile.ZipFile(macro_buf, "w") as zf:
        zf.writestr("xl/vbaProject.bin", b"macro")
    macro_r = c.post("/v1/data-lab/inspect", files={"file": ("macro.xlsx", macro_buf.getvalue(), "application/octet-stream")})
    assert macro_r.status_code == 400 and macro_r.json()["code"] == "MACROS_NOT_ALLOWED"

    # Formula cell inside XLSX
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["fy", "sales"])
    ws.append([2025, "=SUM(1,2)"])
    fbuf = io.BytesIO()
    wb.save(fbuf)
    form_r = c.post("/v1/data-lab/inspect", files={"file": ("form.xlsx", fbuf.getvalue(), "application/octet-stream")})
    assert form_r.status_code == 400 and form_r.json()["code"] == "FORMULA_NOT_ALLOWED"

    # Ensure engine exports remain clean
    assert "sales" in E.MONEY_FIELDS
