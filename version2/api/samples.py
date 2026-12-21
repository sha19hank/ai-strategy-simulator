"""Five diverse synthetic sample company archetypes for interactive testing on /rate."""
from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

V2_ROOT = Path(__file__).resolve().parents[1]
REF_KIT_DIR = V2_ROOT / "reference_kit"

ARCHETYPE_META: dict[str, dict[str, str]] = {
    "demopharma": {
        "id": "demopharma",
        "label": "DemoPharma",
        "company_name": "DemoPharma (synthetic)",
        "segment": "api",
        "statement_status": "audited",
        "tagline": "Balanced all-rounder (Yellow, High confidence 0.865)",
    },
    "debt_free_biotech": {
        "id": "debt_free_biotech",
        "label": "DebtFreeBiotech",
        "company_name": "DebtFreeBiotech (synthetic)",
        "segment": "biologics",
        "statement_status": "audited",
        "tagline": "Zero interest expense (debt_free ICR flag) & high R&D",
    },
    "high_leverage": {
        "id": "high_leverage",
        "label": "HighLeverageMaker",
        "company_name": "HighLeverageMaker (synthetic)",
        "segment": "formulations_export",
        "statement_status": "audited",
        "tagline": "Triggers leverage-driven ROE gate (EM > 1.5× industry)",
    },
    "loss_burn_api": {
        "id": "loss_burn_api",
        "label": "LossBurnAPI",
        "company_name": "LossBurnAPI (synthetic)",
        "segment": "api",
        "statement_status": "unaudited",
        "tagline": "Double-negative CFO/PAT (Red), ICR floor breach & 2-yr CFO cap",
    },
    "tier0_startup": {
        "id": "tier0_startup",
        "label": "Tier0Startup",
        "company_name": "Tier0Startup (synthetic)",
        "segment": "formulations_domestic",
        "statement_status": "audited",
        "tagline": "Only 4 core T0 fields — capped & labelled partial",
    },
}


def load_archetype_frame(archetype: str) -> tuple[pd.DataFrame, dict[str, str]]:
    """Return (canonical DataFrame in INR million, metadata) for the chosen archetype."""
    if archetype not in ARCHETYPE_META:
        raise KeyError(f"Unknown archetype '{archetype}'. Available: {sorted(ARCHETYPE_META)}")
    meta = ARCHETYPE_META[archetype]
    df = pd.read_csv(REF_KIT_DIR / "sample_company_DemoPharma.csv")

    if archetype == "demopharma":
        return df, meta

    if archetype == "debt_free_biotech":
        # Distinct debt-free, R&D-heavy biotech profile (high equity, leaner WC, strong growth)
        df["sales"] = df["sales"] * [0.85, 0.90, 0.96, 1.04, 1.15][: len(df)]
        df["pat"] = df["sales"] * 0.145
        df["pbt"] = df["pat"] * 1.22
        df["income_tax"] = df["pbt"] - df["pat"]
        df["total_borrowings"] = 0.0
        df["finance_cost"] = 0.0
        df["rd_expense"] = df["sales"] * 0.14
        df["inventories"] = df["inventories"] * 0.72
        df["trade_receivables"] = df["trade_receivables"] * 0.85
        df["net_worth"] = df["total_assets"] * 0.78
        df["cfo"] = df["pat"] * 1.08
        return df, meta

    if archetype == "high_leverage":
        # Push EM > 1.5x industry while keeping ROA <= industry ROA and ROE high
        df["net_worth"] = df["total_assets"] * 0.25
        df["total_borrowings"] = df["total_assets"] * 0.55
        df["pat"] = df["total_assets"] * 0.08
        df["pbt"] = df["pat"] * 1.25
        df["income_tax"] = df["pbt"] - df["pat"]
        return df, meta

    if archetype == "loss_burn_api":
        # Two consecutive years of operating losses & negative CFO
        for yr in (2024, 2025):
            mask = df["fy"] == yr
            df.loc[mask, "pat"] = -180.0
            df.loc[mask, "pbt"] = -180.0
            df.loc[mask, "income_tax"] = 0.0
            df.loc[mask, "cfo"] = -320.0
        return df, meta

    # tier0_startup: only the 4 T0 core fields across 3 years
    t0 = df[["fy", "sales", "pat", "total_assets", "net_worth"]].iloc[-3:].reset_index(drop=True)
    return t0, meta


def list_archetypes() -> list[dict[str, Any]]:
    """Return ordered metadata list of all sample archetypes."""
    return [dict(v) for v in ARCHETYPE_META.values()]
