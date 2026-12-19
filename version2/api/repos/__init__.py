"""Typed repository isolation boundary: BenchmarkRepo vs WorkspaceRepo(tenant_id)."""
from __future__ import annotations

from .benchmark_repo import BenchmarkRepo
from .workspace_repo import WorkspaceRecord, WorkspaceRepo

__all__ = ["BenchmarkRepo", "WorkspaceRecord", "WorkspaceRepo"]
