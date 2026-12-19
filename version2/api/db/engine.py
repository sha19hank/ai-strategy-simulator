"""SQLAlchemy 2.0 engine, session factory, and Alembic migration runner."""
from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

_ALEMBIC_INI = Path(__file__).resolve().parent / "alembic.ini"


def create_db_engine(database_url: str) -> Engine:
    """Create a pooled SQLAlchemy engine for PostgreSQL."""
    return create_engine(database_url, pool_pre_ping=True, future=True)


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    """Create a SQLAlchemy sessionmaker bound to `engine`."""
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)


def run_migrations(database_url: str) -> None:
    """Apply Alembic migrations up to head against `database_url`."""
    cfg = Config(str(_ALEMBIC_INI))
    cfg.set_main_option("sqlalchemy.url", database_url)
    command.upgrade(cfg, "head")
