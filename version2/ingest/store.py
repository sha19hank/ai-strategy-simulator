"""Read-only DuckDB query layer over published Parquet benchmark snapshots."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import duckdb
import pandas as pd

from .publisher import DEFAULT_DERIVED_DIR


class BenchmarkStore:
    """Read-only DuckDB interface over a versioned CMIE Parquet snapshot."""

    def __init__(
        self,
        derived_dir: Path = DEFAULT_DERIVED_DIR,
        pack_id: str = "pharma_in",
        data_version: str | None = None,
    ) -> None:
        pack_dir = Path(derived_dir) / pack_id
        if data_version is None:
            latest_file = pack_dir / "latest.json"
            if not latest_file.is_file():
                raise FileNotFoundError(
                    f"No published snapshot found at {latest_file}. Run: python -m version2.ingest.build"
                )
            latest = json.loads(latest_file.read_text(encoding="utf-8"))
            data_version = str(latest["data_version"])
        self.pack_id = pack_id
        self.data_version = data_version
        self.snapshot_dir = pack_dir / data_version
        if not self.snapshot_dir.is_dir():
            raise FileNotFoundError(f"Snapshot directory not found: {self.snapshot_dir}")

        self._conn = duckdb.connect(database=":memory:", read_only=False)
        for table in ("industry_inputs", "published_reference", "market_share_hhi"):
            parquet_path = (self.snapshot_dir / f"{table}.parquet").as_posix().replace("'", "''")
            self._conn.execute(f"CREATE VIEW {table} AS SELECT * FROM read_parquet('{parquet_path}')")

    def close(self) -> None:
        """Close the in-memory DuckDB connection."""
        self._conn.close()

    def __enter__(self) -> BenchmarkStore:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def load_manifest(self) -> dict[str, Any]:
        """Return parsed manifest.json metadata for the active snapshot."""
        data = json.loads((self.snapshot_dir / "manifest.json").read_text(encoding="utf-8"))
        return dict(data)

    def load_industry_inputs(self) -> pd.DataFrame:
        """Return canonical industry_inputs DataFrame indexed by `fy`."""
        df = self._conn.execute("SELECT * FROM industry_inputs ORDER BY fy").fetchdf()
        return df.set_index("fy")

    def load_published_reference(self) -> pd.DataFrame:
        """Return CMIE published validation targets indexed by `fy`."""
        df = self._conn.execute("SELECT * FROM published_reference ORDER BY fy").fetchdf()
        return df.set_index("fy")

    def load_market_share_hhi(self) -> pd.DataFrame:
        """Return annual bounded HHI DataFrame."""
        df: pd.DataFrame = self._conn.execute("SELECT * FROM market_share_hhi ORDER BY fy").fetchdf()
        return df

    def query(self, sql: str) -> pd.DataFrame:
        """Run a read-only SQL query against registered snapshot views."""
        stripped = sql.strip().lower()
        if not (stripped.startswith("select") or stripped.startswith("with")):
            raise ValueError("BenchmarkStore.query() only permits SELECT / WITH read-only queries")
        df: pd.DataFrame = self._conn.execute(sql).fetchdf()
        return df
