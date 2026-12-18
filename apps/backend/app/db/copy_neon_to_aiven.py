"""One-off copy of the app's data from Neon (PostgreSQL) to Aiven (MySQL).

The tables must already exist on Aiven (alembic upgrade head) and be empty.
Original ids are kept, so every relationship survives.

    NEON_DATABASE_URL   postgresql+psycopg2://user:pass@host/db?sslmode=require
    AIVEN_DATABASE_URL  mysql+pymysql://user:pass@host:port/db?ssl_ca=/app/aiven-ca.pem

Modes (nothing is written unless --apply is given):
    (default)   Dry run: shows whether Neon is taking writes, compares schemas,
                counts rows and looks for rows that would not copy cleanly.
    --apply     Copies everything in ONE transaction on Aiven (all or nothing),
                then compares row counts and the highest ids.

Run it inside the backend container so ssl_ca=/app/aiven-ca.pem resolves; see
the command in the answer / README. Passwords are never printed.
"""
import argparse
import os
import sys
import time
from datetime import datetime, timezone

from sqlalchemy import MetaData, Table, create_engine, inspect, text

# Parents before children.
TABLES = ["users", "todo_lists", "todos"]
BATCH = 500


def url_from_env(name: str) -> str:
    value = os.getenv(name)
    if not value:
        sys.exit(f"{name} is not set.")
    if value.startswith(("postgres://", "postgresql://")):
        value = "postgresql+psycopg2://" + value.split("://", 1)[1]
    if value.startswith("mysql://"):
        value = "mysql+pymysql://" + value.split("://", 1)[1]
    return value


def fix_value(v):
    """Neon timestamps are timezone-aware; MySQL DATETIME is not. Store UTC."""
    if isinstance(v, datetime) and v.tzinfo is not None:
        return v.astimezone(timezone.utc).replace(tzinfo=None)
    return v


def neon_activity(src) -> bool:
    """Sample Neon's own counters twice. Returns True if it looks busy."""
    q = text(
        "SELECT tup_inserted, tup_updated, tup_deleted, xact_commit "
        "FROM pg_stat_database WHERE datname = current_database()"
    )
    print("\n== Is Neon taking writes? (sampling for 15 seconds)")
    with src.connect() as c:
        a = c.execute(q).one()
        sessions = c.execute(
            text(
                "SELECT usename, state, count(*) FROM pg_stat_activity "
                "WHERE datname = current_database() AND pid <> pg_backend_pid() "
                "GROUP BY 1, 2 ORDER BY 3 DESC"
            )
        ).all()
    time.sleep(15)
    with src.connect() as c:
        b = c.execute(q).one()
    ins, upd, dele = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    print(f"   rows inserted/updated/deleted in 15s: {ins}/{upd}/{dele}")
    print(f"   other open sessions: {sum(s[2] for s in sessions)}")
    for user, state, n in sessions:
        print(f"     {user}  {state}  x{n}")
    with src.connect() as c:
        for t in ("users", "todo_lists", "todos"):
            newest = c.execute(text(f'SELECT max(created_at) FROM "{t}"')).scalar()
            print(f"   newest {t}.created_at: {newest}")
    busy = (ins + upd + dele) > 0
    print("   -> WRITES SEEN: pause the app before --apply." if busy else
          "   -> No writes in the sample window. Not proof; the app may just be idle.")
    return busy


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="actually copy the data")
    ap.add_argument("--skip-activity", action="store_true", help="skip the 15s Neon write check")
    args = ap.parse_args()

    src = create_engine(url_from_env("NEON_DATABASE_URL"), pool_pre_ping=True)
    dst = create_engine(url_from_env("AIVEN_DATABASE_URL"), pool_pre_ping=True)

    problems: list[str] = []

    if not args.skip_activity:
        neon_activity(src)

    print("\n== Schema check")
    s_insp, d_insp = inspect(src), inspect(dst)
    for t in TABLES:
        if t not in s_insp.get_table_names():
            problems.append(f"Neon has no table {t}")
            continue
        if t not in d_insp.get_table_names():
            problems.append(f"Aiven has no table {t} (run alembic upgrade head)")
            continue
        s_cols = {c["name"]: c for c in s_insp.get_columns(t)}
        d_cols = {c["name"]: c for c in d_insp.get_columns(t)}
        only_src = sorted(set(s_cols) - set(d_cols))
        only_dst = sorted(set(d_cols) - set(s_cols))
        if only_src:
            problems.append(f"{t}: columns only on Neon (would be dropped): {only_src}")
        for name in only_dst:
            c = d_cols[name]
            if not c["nullable"] and c.get("default") is None and not c.get("autoincrement"):
                problems.append(f"{t}.{name}: required on Aiven, missing on Neon")
        for name in set(s_cols) & set(d_cols):
            sl, dl = getattr(s_cols[name]["type"], "length", None), getattr(d_cols[name]["type"], "length", None)
            if sl and dl and sl > dl:
                problems.append(f"{t}.{name}: Neon allows {sl} chars, Aiven only {dl}")
        print(f"   {t}: ok" if not (only_src or only_dst) else f"   {t}: column differences listed below")

    if problems:
        print("\nStopping, schema problems:")
        for p in problems:
            print("  -", p)
        sys.exit(1)

    print("\n== Row counts")
    with src.connect() as s, dst.connect() as d:
        src_counts = {t: s.execute(text(f'SELECT count(*) FROM "{t}"')).scalar() for t in TABLES}
        dst_counts = {t: d.execute(text(f"SELECT count(*) FROM `{t}`")).scalar() for t in TABLES}
        for t in TABLES:
            print(f"   {t:12} neon={src_counts[t]:<8} aiven={dst_counts[t]}")
        for t, n in dst_counts.items():
            if n:
                problems.append(f"Aiven {t} is not empty ({n} rows); refusing to copy over it")

        print("\n== Data checks on Neon")
        checks = {
            "todo_lists with a missing user": 'SELECT count(*) FROM todo_lists l LEFT JOIN users u ON u.id = l.user_id WHERE u.id IS NULL',
            "todos with a missing user": 'SELECT count(*) FROM todos t LEFT JOIN users u ON u.id = t.user_id WHERE u.id IS NULL',
            "todos with a missing list": 'SELECT count(*) FROM todos t LEFT JOIN todo_lists l ON l.id = t.list_id WHERE t.list_id IS NOT NULL AND l.id IS NULL',
        }
        for label, sql in checks.items():
            n = s.execute(text(sql)).scalar()
            print(f"   {label}: {n}")
            if n:
                problems.append(f"{label}: {n} (Aiven would reject these)")
        states = [r[0] for r in s.execute(text("SELECT DISTINCT state FROM todos"))]
        print(f"   distinct todos.state values: {states}")

    if problems:
        print("\nStopping, problems found:")
        for p in problems:
            print("  -", p)
        sys.exit(1)

    if not args.apply:
        print("\nDry run only: nothing was written. Re-run with --apply to copy.")
        return

    print("\n== Copying (one transaction on Aiven)")
    dst_meta = MetaData()
    with src.connect() as s, dst.begin() as d:
        for t in TABLES:
            table = Table(t, dst_meta, autoload_with=dst)
            cols = [c.name for c in table.columns]
            src_cols = {c["name"] for c in s_insp.get_columns(t)}
            cols = [c for c in cols if c in src_cols]
            col_sql = ", ".join(f'"{c}"' for c in cols)
            result = s.execution_options(stream_results=True).execute(
                text(f'SELECT {col_sql} FROM "{t}" ORDER BY id')
            )
            copied = 0
            while True:
                rows = result.fetchmany(BATCH)
                if not rows:
                    break
                d.execute(table.insert(), [
                    {c: fix_value(v) for c, v in zip(cols, row)} for row in rows
                ])
                copied += len(rows)
            print(f"   {t}: {copied} rows")
    # The with-block commits only if nothing raised.

    print("\n== Verify")
    ok = True
    with src.connect() as s, dst.connect() as d:
        for t in TABLES:
            sn = s.execute(text(f'SELECT count(*), coalesce(max(id), 0) FROM "{t}"')).one()
            dn = d.execute(text(f"SELECT count(*), coalesce(max(id), 0) FROM `{t}`")).one()
            same = tuple(sn) == tuple(dn)
            ok &= same
            print(f"   {t:12} neon count/max id={tuple(sn)}  aiven={tuple(dn)}  {'OK' if same else 'MISMATCH'}")
    sys.exit(0 if ok else 2)


if __name__ == "__main__":
    main()
