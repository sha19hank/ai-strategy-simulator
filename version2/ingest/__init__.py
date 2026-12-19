"""CMIE Excel ingestion, §8.4 hard identity gates, Parquet snapshots, and DuckDB store."""
from __future__ import annotations

from .gates import GateFailureError, GateResult, run_identity_gates
from .publisher import PublishResult, build_and_publish
from .reader import SeriesRecord, apply_unit_overrides, read_cmie_directory, read_market_share_panel
from .store import BenchmarkStore

__all__ = [
    "BenchmarkStore",
    "GateFailureError",
    "GateResult",
    "PublishResult",
    "SeriesRecord",
    "apply_unit_overrides",
    "build_and_publish",
    "read_cmie_directory",
    "read_market_share_panel",
    "run_identity_gates",
]
