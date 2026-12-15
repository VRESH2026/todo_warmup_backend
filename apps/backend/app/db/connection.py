import os
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

URL_DATABSE = os.getenv("DATABASE_URL")
if not URL_DATABSE:
    raise RuntimeError(
        "DATABASE_URL not set. It must be in the environment before db.connection"
    )

# Render's DATABASE_URL starts with postgres:// or postgresql://, which SQLAlchemy maps to psycopg2.
# The app ships psycopg 3, so name the driver explicitly.
for _prefix in ("postgres://", "postgresql://"):
    if URL_DATABSE.startswith(_prefix):
        URL_DATABSE = "postgresql+psycopg://" + URL_DATABSE[len(_prefix):]
        break

class Base(DeclarativeBase):
    pass

engine = create_engine(
    URL_DATABSE,
    pool_pre_ping=True,
    pool_size=int(os.getenv("DB_POOL_SIZE", "5")),
    max_overflow=int(os.getenv("DB_MAX_OVERFLOW", "10")),
    pool_recycle=int(os.getenv("DB_POOL_RECYCLE_SECONDS", "1800"))
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

def get_session() -> Session:
    return SessionLocal()

def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    _ensure_user_is_admin_column()
    _ensure_cell_results_hints_column()
    _ensure_cell_results_solution_columns()
    _ensure_bookmark_text_columns()
    _ensure_user_activity_day_is_datetime()


def _ensure_user_is_admin_column() -> None:
    # create_all doesn't alter existing tables, so add the column to pre-existing databases.
    if "is_admin" in {c["name"] for c in inspect(engine).get_columns("users")}:
        return
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE users ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT FALSE"))


def _ensure_cell_results_hints_column() -> None:
    if "hints_used" in {c["name"] for c in inspect(engine).get_columns("cell_results")}:
        return
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE cell_results ADD COLUMN hints_used INTEGER NOT NULL DEFAULT 0"))

def _ensure_bookmark_text_columns() -> None:
    existing = {c["name"] for c in inspect(engine).get_columns("reading_bookmarks")}
    with engine.begin() as conn:
        for name in ("text", "prefix", "suffix"):
            if name not in existing:
                conn.execute(text(f"ALTER TABLE reading_bookmarks ADD COLUMN {name} TEXT NOT NULL DEFAULT ''"))
        if "color" not in existing:
            conn.execute(text("ALTER TABLE reading_bookmarks ADD COLUMN color VARCHAR(7) NOT NULL DEFAULT ''"))


def _ensure_cell_results_solution_columns() -> None:
    existing = {c["name"] for c in inspect(engine).get_columns("cell_results")}
    with engine.begin() as conn:
        if "revealed_parts" not in existing:
            conn.execute(text("ALTER TABLE cell_results ADD COLUMN revealed_parts TEXT NOT NULL DEFAULT ''"))
        if "jumped" not in existing:
            conn.execute(text("ALTER TABLE cell_results ADD COLUMN jumped BOOLEAN NOT NULL DEFAULT FALSE"))
            # Earlier jumps credited cells that were never submitted: passed with no attempts.
            conn.execute(text("UPDATE cell_results SET jumped = TRUE WHERE passed AND attempts = 0"))
        if "solution_penalty" not in existing:
            conn.execute(text("ALTER TABLE cell_results ADD COLUMN solution_penalty INTEGER NOT NULL DEFAULT 0"))


def _ensure_user_activity_day_is_datetime() -> None:
    # The first version of user_activity stored `day` as a DATE; it is now a timestamp (midnight UTC).
    if engine.dialect.name != "postgresql":
        return
    columns = {c["name"]: c for c in inspect(engine).get_columns("user_activity")}
    if "day" in columns and type(columns["day"]["type"]).__name__ == "DATE":
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE user_activity ALTER COLUMN day TYPE TIMESTAMP WITH TIME ZONE USING day::timestamp AT TIME ZONE 'UTC'"))
