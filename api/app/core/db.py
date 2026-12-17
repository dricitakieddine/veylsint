"""SQLite persistence via SQLModel. Single-user, one file in the data volume."""
from __future__ import annotations

from sqlalchemy import event, text
from sqlalchemy.engine import Engine
from sqlmodel import SQLModel, Session, create_engine

from .settings import DATA_DIR, DB_PATH

DATA_DIR.mkdir(parents=True, exist_ok=True)

engine = create_engine(
    f"sqlite:///{DB_PATH}",
    echo=False,
    connect_args={"check_same_thread": False, "timeout": 30.0},
)


@event.listens_for(Engine, "connect")
def _set_sqlite_pragma(dbapi_conn, _record):  # noqa: ANN001
    cur = dbapi_conn.cursor()
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA synchronous=NORMAL")
    cur.execute("PRAGMA foreign_keys=ON")
    cur.execute("PRAGMA busy_timeout=30000")
    cur.close()


def _column_exists(conn, table: str, column: str) -> bool:
    rows = conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
    return any(r[1] == column for r in rows)


def _migrate() -> None:
    """Add Phase 6 columns to pre-existing tables.

    SQLite does not support ADD COLUMN IF NOT EXISTS via SQLModel's
    create_all, so migrate existing databases manually and idempotently.
    New tables (evidence, evidence_relationship, case_audit_log) are created
    by create_all below.
    """
    from app import models  # noqa: F401

    with engine.begin() as conn:
        if _column_exists(conn, "cases", "id"):
            if not _column_exists(conn, "cases", "reference"):
                conn.execute(text("ALTER TABLE cases ADD COLUMN reference VARCHAR DEFAULT ''"))
            if not _column_exists(conn, "cases", "status"):
                conn.execute(text("ALTER TABLE cases ADD COLUMN status VARCHAR DEFAULT 'Open'"))
            if not _column_exists(conn, "cases", "priority"):
                conn.execute(text("ALTER TABLE cases ADD COLUMN priority VARCHAR DEFAULT 'medium'"))
            if not _column_exists(conn, "cases", "tags"):
                conn.execute(text("ALTER TABLE cases ADD COLUMN tags VARCHAR DEFAULT '[]'"))


def init_db() -> None:
    # import models so SQLModel.metadata is populated
    from app import models  # noqa: F401

    SQLModel.metadata.create_all(engine)
    _migrate()


def get_session() -> Session:
    return Session(engine)
