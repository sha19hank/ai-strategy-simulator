"""Flagged L2 curated peer archetypes and dormant L3 community-pool preview route (M8)."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from version2.engine import load_yaml_spec

V2_ROOT = Path(__file__).resolve().parents[2]
PEER_GROUPS_PATH = V2_ROOT / "specs" / "peer_groups.yaml"

router = APIRouter()


@router.get("/v1/peers/preview", tags=["peers"])
def peers_preview(request: Request) -> JSONResponse:
    """Return curated L2 peer archetypes and dormant L3 k-anonymity policy preview."""
    raw, spec_hash = load_yaml_spec(PEER_GROUPS_PATH)
    groups = raw.get("groups") or {}
    items = [
        {
            "segment": str(seg),
            "label": str(info.get("label", seg)),
            "description": str(info.get("description", "")),
            "segment_match_weight": float(info.get("segment_match_weight", 0.85)),
            "l2_status": "flagged_fallback_L0_L1",
            "peer_count": 0,
        }
        for seg, info in groups.items()
    ]
    return JSONResponse(
        content={
            "l2_enabled": False,
            "l2_note": (
                "Curated L2 peer pools are feature-flagged until licensed peer-level rows are "
                "loaded. Ratings automatically use verified L0/L1 industry aggregates."
            ),
            "min_peers_band_with_warning": int(raw.get("min_peers_band_with_warning", 5)),
            "min_peers_full_rating": int(raw.get("min_peers_full_rating", 15)),
            "winsorize_quantiles": list(raw.get("winsorize_quantiles", [0.05, 0.95])),
            "l3_enabled": bool(request.app.state.settings.allow_pool_contributions),
            "l3_k_min": 10,
            "l3_note": (
                "Community pool (L3) is dormant and default-off. Even when enabled, cells with "
                "fewer than 10 distinct contributors (plus complementary cells) are suppressed."
            ),
            "peer_groups_hash": spec_hash,
            "groups": items,
        }
    )
