# Porting the database from PostgreSQL 16 to MySQL 8

The app's tables are currently defined by two Alembic migrations against
PostgreSQL. `apps/backend/app/db/schema.sql` is the same schema expressed for MySQL 8, with
identical table, column and index names, so the SQLAlchemy models in
`apps/backend/app/db/models.py` bind to it unchanged.

Five differences are *not* cosmetic. Read these before switching.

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
- **Plain `DATETIME` truncates microseconds.** `apps/backend/app/db/schema.sql` therefore uses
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

## 2. Email comparison is pinned case-sensitive to match PostgreSQL

PostgreSQL compares `VARCHAR` byte-for-byte, so `Alice@x.com` and `alice@x.com`
are two different accounts. MySQL's default collation
(`utf8mb4_unicode_ci`) is case-insensitive and would treat them as the same
row, so the two databases would disagree about what counts as a duplicate —
signup returning `409` on one and `201` on the other.

`users.email` is therefore declared with an explicit case-sensitive collation:

```sql
email VARCHAR(255) COLLATE utf8mb4_0900_as_cs NOT NULL
```

The rest of the table stays `utf8mb4_unicode_ci`; only the comparison rule for
this one column changes. With it in place, MySQL rejects exactly the duplicates
PostgreSQL rejects and no others.

### The duplicate-account gap this leaves open

Both databases now allow `Alice@x.com` and `alice@x.com` to exist as separate
accounts, which is a real duplicate-account bug on *both*. Pinning the
collation makes the two agree; it does not fix the underlying issue.

The fix belongs in the application, not in a collation, because it then holds
identically on either database:

```python
email = payload.email.strip().lower()
```

Applied in `routers/auth.py` to both signup and login, used for the lookup and
the stored value. `EmailStr` will not do it: it lower-cases the domain but
preserves the local part, so `Alice@X.com` arrives as `Alice@x.com`.

Worth doing for a second reason. The lockout in `auth.py` keys on the submitted
email string, so each capitalisation gets its own attempt counter. That is
harmless while lookups are case-sensitive — a wrong-case attempt can never
succeed — but it becomes a lockout bypass the moment anyone makes email
matching case-insensitive at either layer. Normalising first closes both the
duplicate accounts and that trap in one line.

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

## 5. The position migration contains PostgreSQL-only SQL

`c3d5e7f9a1b2_add_item_position.py` adds `todos.position` and then backfills it
so existing items keep their current order:

```sql
UPDATE todos SET position = r.pos FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY list_id ORDER BY id) - 1 AS pos FROM todos
) AS r WHERE todos.id = r.id
```

`UPDATE ... FROM` is PostgreSQL syntax. **MySQL does not support it** and will
fail with a syntax error, so `alembic upgrade head` stops at this migration on
MySQL. The `ADD COLUMN` either side is fine; it is only the backfill.

MySQL spells the same thing as a multi-table `UPDATE ... JOIN`. The window
function is fine — MySQL 8 supports `ROW_NUMBER()`:

```sql
UPDATE todos AS t
  JOIN (SELECT id, ROW_NUMBER() OVER (PARTITION BY list_id ORDER BY id) - 1 AS pos
          FROM todos) AS r
    ON t.id = r.id
   SET t.position = r.pos
```

To keep one migration working on both, branch on the dialect:

```python
def upgrade() -> None:
    op.add_column("todos", sa.Column("position", sa.Integer(), nullable=False, server_default="0"))
    ranked = ("SELECT id, ROW_NUMBER() OVER (PARTITION BY list_id ORDER BY id) - 1 AS pos "
              "FROM todos")
    if op.get_bind().dialect.name == "mysql":
        op.execute(f"UPDATE todos AS t JOIN ({ranked}) AS r ON t.id = r.id SET t.position = r.pos")
    else:
        op.execute(f"UPDATE todos SET position = r.pos FROM ({ranked}) AS r WHERE todos.id = r.id")
```

The MySQL form is exercised by `.github/workflows/db.yml`, which runs it
against a real server and checks the resulting order.

`apps/backend/app/db/schema.sql` is unaffected — it creates `position` with its default rather
than migrating into it — so this only matters for databases that already hold
data, and for anyone running Alembic against MySQL.

## Which definition is authoritative?

Alembic stays the source of truth. The migrations are dialect-agnostic enough
to run against MySQL as-is, so the normal path on a fresh database is still:

```bash
alembic upgrade head
```

`apps/backend/app/db/schema.sql` exists to be *read* — a single reviewable file showing exactly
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
   name, column type and index name in `apps/backend/app/db/schema.sql` matches that output.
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
   `apps/backend/app/db/README.md`.

Still outstanding: running the project's own test suite against MySQL.
