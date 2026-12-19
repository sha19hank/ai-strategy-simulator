"""CLI entrypoint: python -m version2.ingest.build."""
from __future__ import annotations

import argparse
from pathlib import Path

from .publisher import DEFAULT_DERIVED_DIR, DEFAULT_RAW_DIR, build_and_publish


def main() -> int:
    """Run CMIE ingestion, enforce §8.4 gates, and publish Parquet snapshot."""
    parser = argparse.ArgumentParser(description="Build & publish V2 CMIE benchmark snapshot.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    parser.add_argument("--derived-dir", type=Path, default=DEFAULT_DERIVED_DIR)
    args = parser.parse_args()

    res = build_and_publish(raw_dir=args.raw_dir, derived_dir=args.derived_dir)
    print(f"Published snapshot: {res.data_version}")
    print(f"Directory: {res.snapshot_dir}")
    print(f"Rows: {res.rows} | Provisional years: {res.provisional_years}")
    for g in res.gates:
        state = "PASS" if g.passed else "FAIL"
        print(f"  [{state}] {g.name}: max={g.max_residual:.6g} <= {g.tolerance:.6g} {g.unit}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
