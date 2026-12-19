"""Initial V2 schemas (benchmark, entity, tenant, pool), roles, and RLS policies.

Revision ID: 0001_initial_schemas
Revises:
Create Date: 2026-12-19
"""
from __future__ import annotations

from pathlib import Path

from alembic import op

revision = "0001_initial_schemas"
down_revision = None
branch_labels = None
depends_on = None

_SQL_PATH = Path(__file__).resolve().parents[2] / "sql" / "0001_initial_schemas.sql"


def upgrade() -> None:
    sql = _SQL_PATH.read_text(encoding="utf-8")
    op.execute(sql)


def downgrade() -> None:
    op.execute(
        """
        DROP SCHEMA IF EXISTS pool CASCADE;
        DROP SCHEMA IF EXISTS tenant CASCADE;
        DROP SCHEMA IF EXISTS entity CASCADE;
        DROP SCHEMA IF EXISTS benchmark CASCADE;
        """
    )
