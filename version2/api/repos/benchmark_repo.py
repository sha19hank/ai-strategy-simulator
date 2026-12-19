"""Read-only benchmark repository — structurally isolated from tenant data."""
from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

from version2.ingest.publisher import DEFAULT_DERIVED_DIR
from version2.ingest.store import BenchmarkStore


class BenchmarkRepo:
    """Public/shared benchmark reader backed strictly by versioned Parquet/DuckDB snapshots.

    Has zero reference to tenant schemas, WorkspaceRepo, or private user tables.
    """

    def __init__(
        self,
        derived_dir: Path = DEFAULT_DERIVED_DIR,
        pack_id: str = "pharma_in",
        data_version: str | None = None,
    ) -> None:
        self._derived_dir = Path(derived_dir)
        self._pack_id = pack_id
        self._data_version = data_version

    def _open(self) -> BenchmarkStore:
        return BenchmarkStore(
            derived_dir=self._derived_dir,
            pack_id=self._pack_id,
            data_version=self._data_version,
        )

    def get_industry_inputs(self) -> pd.DataFrame:
        """Return canonical industry aggregate inputs indexed by `fy`."""
        with self._open() as store:
            return store.load_industry_inputs()

    def get_published_reference(self) -> pd.DataFrame:
        """Return CMIE published validation targets indexed by `fy`."""
        with self._open() as store:
            return store.load_published_reference()

    def get_market_share_hhi(self) -> pd.DataFrame:
        """Return annual bounded HHI DataFrame."""
        with self._open() as store:
            return store.load_market_share_hhi()

    def get_manifest(self) -> dict[str, Any]:
        """Return snapshot manifest metadata."""
        with self._open() as store:
            return store.load_manifest()
