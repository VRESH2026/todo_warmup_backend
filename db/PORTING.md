# Porting the database from PostgreSQL 16 to MySQL 8

The app's tables are currently defined by two Alembic migrations against
PostgreSQL. `db/schema.sql` is the same schema expressed for MySQL 8, with
identical table, column and index names, so the SQLAlchemy models in
`apps/backend/app/db/models.py` bind to it unchanged.

Four differences are *not* cosmetic. Read these before switching.

## 1. MySQL has no `timestamp with time zone`

The models declare `created_at` as `sa.DateTime(timezone=True)`. PostgreSQL
stores that as `timestamptz` and hands back an aware datetime. MySQL has no
equivalent: the closest type is `DATETIME`, which stores the wall-clock value
and discards the offset.

Consequences:

- **`created_at` comes back naive.** Pydantic then serialises it without the
  `+00:00` suffix, so `created_at` in API responses changes from
  `2026-12-16T10:30:00+00:00` to `2026-12-16T10:30:00`. Any client that parses
  it as UTC-by-assumption is fine; one that requires an explicit offset is not.
- **Plain `DATETIME` truncates microseconds.** `db/schema.sql` therefore uses
  `DATETIME(6)`, which preserves the precision Python's `datetime` carries. Had
  it used bare `DATETIME`, timestamps would silently round to the second and any
  test comparing exact values would fail.

What to do: keep writing UTC (the app already does, via `utcnow()`), make sure
every connection runs with `time_zone = '+00:00'`, and have the app re-attach
`timezone.utc` when reading if aware datetimes matter to the API contract.

One consequence of using `DATETIME(6)`: because SQLAlchemy's own MySQL output
for these models is bare `DATETIME`, `alembic revision --autogenerate` may
report the fractional-second precision as a type difference and offer to
"fix" it back to `DATETIME`. Decline that, or set the precision explicitly in
the model with `mysql.DATETIME(fsp=6)`.

## 2. Email uniqueness becomes case-insensitive

PostgreSQL compares `VARCHAR` byte-for-byte, so `Alice@x.com` and
`alice@x.com` are two different accounts in the current database. MySQL's
`utf8mb4_unicode_ci` collation is case-insensitive, so the unique index on
`users.email` treats them as the same account and signup returns 409.

This is a deliberate improvement — two accounts differing only in capitalisation
is a real duplicate-account bug, and the brief asks for clear duplicate-account
errors. But it **is** a behaviour change, and a test that registers two such
addresses expecting both to succeed will start failing.

To keep PostgreSQL's exact behaviour instead:

```sql
ALTER TABLE users MODIFY email VARCHAR(255)
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL;
```

The better long-term fix is for the app to normalise email to lower case on
signup and login, which makes the behaviour explicit in code rather than a
property of a collation.

## 3. The enum is inline, not a named type

`sa.Enum('open', 'done', name='todo_state')` creates a reusable `todo_state`
type on PostgreSQL. MySQL inlines the values into the column instead. The
accepted strings are identical, so the API contract does not change, but:

- Adding a third state later is `ALTER TABLE todos MODIFY COLUMN state
  ENUM('open','done','archived') ...`, not `ALTER TYPE todo_state ADD VALUE`.
- The first migration's `downgrade()` ends with
  `sa.Enum(name='todo_state').drop(op.get_bind(), checkfirst=True)`. That is a
  PostgreSQL operation; on MySQL there is no separate type to drop and the call
  does nothing. Harmless, but it means a downgrade is not symmetrical across
  the two databases.

## 4. The driver and URL change

`apps/backend/app/db/connection.py` rewrites `postgres://` and `postgresql://`
prefixes to `postgresql+psycopg`. A MySQL URL passes through that loop
untouched, so **no change to `connection.py` is required**:

```
DATABASE_URL=mysql+pymysql://user:password@host:3306/todo?ssl_verify_cert=true&ssl_verify_identity=true
```

What does need changing:

- `requirements.txt` — add `PyMySQL` (and `cryptography`, which PyMySQL needs
  for MySQL 8's default `caching_sha2_password` authentication). `psycopg` can
  stay until the move is proven.
- `podman-compose.yml` — swap the `postgres:16` service for `mysql:8`, and
  rename the `POSTGRES_*` variables.
- The hosting plan. Render offers managed PostgreSQL but **not** MySQL, so the
  database has to live off-platform and be reached over TLS. Keep
  `ssl_verify_cert` and `ssl_verify_identity` on; without them the driver will
  happily accept any certificate.

## Which definition is authoritative?

Alembic stays the source of truth. The migrations are dialect-agnostic enough
to run against MySQL as-is, so the normal path on a fresh database is still:

```bash
alembic upgrade head
```

`db/schema.sql` exists to be *read* — a single reviewable file showing exactly
what MySQL ends up with, and a fast way to provision a database without a
Python environment. If you provision from it, tell Alembic the migrations are
already applied so it does not try to create the tables twice:

```bash
alembic stamp head
```

Do not run both against the same empty database.

## How this was checked

Three checks were run.

1. **Syntax.** `schema.sql` and `seed.sql` parse cleanly under sqlglot's MySQL
   dialect. This catches malformed SQL, not invalid semantics.
2. **Agreement with the models.** The models were reproduced verbatim and
   SQLAlchemy was asked to emit MySQL DDL for them. Every table name, column
   name, column type and index name in `db/schema.sql` matches that output.
   The deliberate differences are: `DATETIME(6)` instead of `DATETIME`,
   `DEFAULT CURRENT_TIMESTAMP(6)` and `DEFAULT 0` added so plain `INSERT`s
   work, explicitly named foreign keys, and an explicit
   `ENGINE`/`CHARSET`/`COLLATE`. (`INT` and `INTEGER` are the same type, as are
   `BOOL` and `TINYINT(1)` — though only `BOOL` avoids MySQL 8.4's
   "integer display width is deprecated" warning.)
3. **Applied to a live server.** MySQL 8.4.9, schema and seed applied to an
   empty database with no errors or warnings, seed row counts confirmed, and
   the ownership rule, cascade delete, case-insensitive email uniqueness and
   the stored password hash all exercised directly. These now run on every
   change under `db/` via `.github/workflows/db.yml`; see the Tests section of
   `db/README.md`.

Still outstanding: running the project's own test suite against MySQL.
