"""BenchmarkProvider ABC with L0/L1 (live), L2 (flagged peers), and L3 (k>=10 pool)."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

import numpy as np
import pandas as pd

from version2.api.repos import BenchmarkRepo
from version2.engine import (
    RatingSpec,
    ResolvedBenchmark,
    ResolvedIndicatorBenchmark,
    build_industry_benchmark,
    load_rating_spec,
    robust_sigma,
)
from version2.engine.canonical import BasisMode


class BenchmarkProvider(ABC):
    """Abstract benchmark resolver feeding pure engine rating calls."""

    @abstractmethod
    def resolve(
        self,
        fy: int,
        segment: str | None = None,
        company_index: pd.Index | None = None,
    ) -> tuple[ResolvedBenchmark, dict[str, Any]]:
        """Return (ResolvedBenchmark, provider_metadata)."""


class IndustryBenchmarkProvider(BenchmarkProvider):
    """Live L0/L1 provider built from verified CMIE Parquet/DuckDB snapshots."""

    def __init__(
        self,
        repo: BenchmarkRepo,
        spec: RatingSpec | None = None,
        dispersion_basis: BasisMode | None = None,
    ) -> None:
        self._repo = repo
        self._spec = spec or load_rating_spec()
        self._dispersion_basis = dispersion_basis

    def resolve(
        self,
        fy: int,
        segment: str | None = None,
        company_index: pd.Index | None = None,
    ) -> tuple[ResolvedBenchmark, dict[str, Any]]:
        industry = self._repo.get_industry_inputs()
        manifest = self._repo.get_manifest()
        data_version = str(manifest.get("data_version", "unknown"))
        bench = build_industry_benchmark(
            industry=industry,
            fy=fy,
            company_index=company_index,
            spec=self._spec,
            dispersion_basis=self._dispersion_basis,
            data_version=data_version,
        )
        return bench, {
            "provider": "L0_L1_industry_aggregate",
            "fallback_used": False,
            "warnings": [],
            "requested_segment": segment,
        }


class CuratedPeerBenchmarkProvider(BenchmarkProvider):
    """Flag-gated L2 curated peer-pool provider with 5/95 winsorization on peer rows only."""

    def __init__(
        self,
        peers_df: pd.DataFrame,
        fallback: BenchmarkProvider,
        enabled: bool = False,
        min_peers_warn: int = 5,
        min_peers_full: int = 15,
        winsor_quantiles: tuple[float, float] = (0.05, 0.95),
        spec: RatingSpec | None = None,
    ) -> None:
        self._peers = peers_df.copy()
        self._fallback = fallback
        self._enabled = enabled
        self._min_warn = min_peers_warn
        self._min_full = min_peers_full
        self._winsor = winsor_quantiles
        self._spec = spec or load_rating_spec()

    def resolve(
        self,
        fy: int,
        segment: str | None = None,
        company_index: pd.Index | None = None,
    ) -> tuple[ResolvedBenchmark, dict[str, Any]]:
        base_bench, base_meta = self._fallback.resolve(
            fy=fy, segment=segment, company_index=company_index
        )
        if not self._enabled or segment is None or self._peers.empty:
            return base_bench, {
                **base_meta,
                "provider": "L2_disabled_fallback_L1" if not self._enabled else "L2_fallback_L1",
                "fallback_used": True,
                "peer_count": 0,
            }

        subset = self._peers[(self._peers["fy"] == fy) & (self._peers["segment"] == segment)]
        n_peers = int(len(subset))
        if n_peers < self._min_warn:
            return base_bench, {
                **base_meta,
                "provider": "L2_insufficient_peers_fallback_L1",
                "fallback_used": True,
                "peer_count": n_peers,
                "warnings": [
                    f"Only {n_peers} peers in segment '{segment}' for FY{fy} (< {self._min_warn}); "
                    "fell back to L0/L1 industry benchmark."
                ],
            }

        q_lo, q_hi = self._winsor
        resolved_inds: dict[str, ResolvedIndicatorBenchmark] = {}
        for ind_spec in self._spec.indicators:
            col = ind_spec.id
            if col not in subset.columns:
                continue
            vals = pd.to_numeric(subset[col], errors="coerce").dropna()
            if len(vals) < self._min_warn:
                continue
            lo_val, hi_val = float(vals.quantile(q_lo)), float(vals.quantile(q_hi))
            wins = vals.clip(lower=lo_val, upper=hi_val)
            med = float(wins.median())
            sig = robust_sigma(wins)
            if not np.isfinite(sig):
                continue
            resolved_inds[col] = ResolvedIndicatorBenchmark(
                value=med, sigma=float(sig), n_obs=int(len(wins))
            )

        if "roa" in subset.columns:
            roa_vals = pd.to_numeric(subset["roa"], errors="coerce").dropna()
            if len(roa_vals) >= self._min_warn:
                wins_roa = roa_vals.clip(
                    lower=float(roa_vals.quantile(q_lo)),
                    upper=float(roa_vals.quantile(q_hi)),
                )
                resolved_inds["roa"] = ResolvedIndicatorBenchmark(
                    value=float(wins_roa.median()),
                    sigma=float(robust_sigma(wins_roa)),
                    n_obs=int(len(wins_roa)),
                )

        em_bench = (
            float(pd.to_numeric(subset["em"], errors="coerce").dropna().median())
            if "em" in subset.columns and subset["em"].notna().any()
            else base_bench.em_benchmark
        )
        roa_bench = (
            resolved_inds["roa"].value if "roa" in resolved_inds else base_bench.roa_benchmark
        )

        warnings: list[str] = []
        if n_peers < self._min_full:
            warnings.append(
                f"Peer pool size ({n_peers}) is between {self._min_warn} and {self._min_full - 1}; "
                "display as peer band with caution."
            )

        bench = ResolvedBenchmark(
            fy=int(fy),
            benchmark_id=f"l2_peer_{segment}_fy{fy}_n{n_peers}",
            data_version=base_bench.data_version,
            level="L2_peer",
            dispersion_source="peer_pool",
            dispersion_basis="closing",
            basis_by_fy=base_bench.basis_by_fy,
            coverage_ratio=base_bench.coverage_ratio,
            status=base_bench.status,
            mean_firm_sales=(
                float(pd.to_numeric(subset["sales"], errors="coerce").dropna().mean())
                if "sales" in subset.columns and subset["sales"].notna().any()
                else base_bench.mean_firm_sales
            ),
            em_benchmark=em_bench,
            roa_benchmark=roa_bench,
            indicators=resolved_inds,
        )
        return bench, {
            "provider": "L2_curated_peer_pool",
            "fallback_used": False,
            "peer_count": n_peers,
            "band_only": n_peers < self._min_full,
            "winsor_quantiles": [q_lo, q_hi],
            "warnings": warnings,
        }


def apply_k_anonymity_suppression(
    cells_df: pd.DataFrame,
    k_min: int = 10,
    count_col: str = "contributor_count",
) -> pd.DataFrame:
    """Enforce k-anonymity + complementary suppression across pool cells.

    Primary rule: suppress any cell with `contributor_count < k_min`.
    Complementary rule: if exactly 1 cell is suppressed (and >= 2 cells exist),
    also suppress the next-smallest cell so the omitted cell cannot be inferred
    by subtracting from the partition total.
    """
    out = cells_df.copy()
    if out.empty:
        out["suppressed"] = pd.Series(dtype=bool)
        out["suppression_reason"] = pd.Series(dtype="object")
        return out

    counts = pd.to_numeric(out[count_col], errors="coerce").fillna(0).astype(int)
    primary_mask = counts < k_min
    out["suppressed"] = primary_mask
    out["suppression_reason"] = pd.Series(
        [f"primary_k_lt_{k_min}" if bool(flag) else None for flag in primary_mask],
        index=out.index,
        dtype="object",
    )

    n_primary = int(primary_mask.sum())
    if n_primary == 1 and len(out) >= 2:
        remaining = counts[~primary_mask]
        if not remaining.empty:
            sec_idx = remaining.idxmin()
            out.loc[sec_idx, "suppressed"] = True
            out.loc[sec_idx, "suppression_reason"] = "complementary"
    return out


class CommunityPoolBenchmarkProvider(BenchmarkProvider):
    """Dormant L3 community-pool provider (OFF by default, enforces k>=10 suppression)."""

    def __init__(
        self,
        pool_cells_df: pd.DataFrame,
        fallback: BenchmarkProvider,
        enabled: bool = False,
        k_min: int = 10,
    ) -> None:
        self._cells = pool_cells_df.copy()
        self._fallback = fallback
        self._enabled = enabled
        self._k_min = k_min

    def get_public_cells(self, fy: int) -> list[dict[str, Any]]:
        """Return k-anonymized cells for `fy`; suppressed cells omit numeric values."""
        if not self._enabled or self._cells.empty:
            return []
        fy_df = self._cells[self._cells["fy"] == fy].copy()
        checked = apply_k_anonymity_suppression(fy_df, k_min=self._k_min)
        rows: list[dict[str, Any]] = []
        for _, row in checked.iterrows():
            suppressed = bool(row["suppressed"])
            rows.append(
                {
                    "fy": int(row["fy"]),
                    "segment": str(row["segment"]),
                    "suppressed": suppressed,
                    "suppression_reason": row["suppression_reason"],
                    "contributor_count": None if suppressed else int(row["contributor_count"]),
                    "metrics_band": None if suppressed else dict(row.get("metrics_band") or {}),
                }
            )
        return rows

    def resolve(
        self,
        fy: int,
        segment: str | None = None,
        company_index: pd.Index | None = None,
    ) -> tuple[ResolvedBenchmark, dict[str, Any]]:
        base_bench, base_meta = self._fallback.resolve(
            fy=fy, segment=segment, company_index=company_index
        )
        return base_bench, {
            **base_meta,
            "provider": "L3_pool_suppressed_or_disabled",
            "l3_enabled": self._enabled,
            "k_min": self._k_min,
            "pool_cells": self.get_public_cells(fy),
        }
