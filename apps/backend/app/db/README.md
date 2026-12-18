# Database (MySQL 8)

Everything about the database lives in this folder, beside the SQLAlchemy
models and the engine that use it.

| File | Purpose |
|---|---|
| [`models.py`](models.py) | The SQLAlchemy models. |
| [`connection.py`](connection.py) | Engine and session setup, and the `DATABASE_URL` normalisation. |
| [`schema.sql`](schema.sql) | The whole schema in one file. Table, column and index names match the Alembic migrations exactly, so the models bind to it without a code change. |
| [`seed.sql`](seed.sql) | A test account with three lists and a mix of open and done items, plus a second account for testing user isolation. Idempotent. |
| [`PORTING.md`](PORTING.md) | What changed in moving from PostgreSQL to MySQL, and the behaviour that differs between them. Read before touching the schema. |
| [`check_app_on_mysql.py`](check_app_on_mysql.py) | Drives the live app against MySQL; run by CI. |

## Applying it

From the repository root:

```bash
mysql --host=<host> --port=<port> --user=<user> --password <database> < apps/backend/app/db/schema.sql
mysql --host=<host> --port=<port> --user=<user> --password <database> < apps/backend/app/db/seed.sql
```

Both files are safe to run more than once.

Alembic remains the source of truth. Its migrations are dialect-agnostic enough
to run against MySQL directly (`alembic upgrade head`), in which case
`schema.sql` serves as a reviewable statement of what MySQL ends up with, and as
a way to provision a database without a Python environment. If you provision
from `schema.sql`, mark the migrations as already applied so Alembic does not
try to create the tables a second time:

```bash
alembic stamp head
```

Do not run both against the same empty database.

## Tables

```
users ──< todo_lists ──< todos
```

| Table | Columns |
|---|---|
| `users` | `id`, `email`, `hashed_password`, `current_lab_index`, `is_admin`, `created_at` |
| `todo_lists` | `id`, `name`, `user_id`, `created_at` |
| `todos` | `id`, `title`, `state`, `user_id`, `list_id`, `due_date`, `position`, `created_at` |

`state` is `ENUM('open','done')`, matching the strings the API speaks.
`created_at` is `DATETIME(6)`, which preserves the microsecond precision a
Python `datetime` carries. `position` is the 0-based drag-and-drop order within
a list; the API orders by `(position, id)` and renumbers the list on reorder.

`users.email` carries an explicit case-sensitive collation
(`utf8mb4_0900_as_cs`) so that equality behaves as it does on PostgreSQL.
Without it MySQL's default would be case-insensitive and the two databases
would disagree about what counts as a duplicate account.

Ownership is carried by `todo_lists.user_id`. Items reach their owner through
`todos.list_id -> todo_lists.user_id`, which is the relationship the API's
`_get_owned()` check relies on.

## Test account

```
judge@example.com / JudgeDemo2026!
```

Three lists and eleven items — seven open, four done — including one overdue due
date and one upcoming. A second account, `other@example.com / OtherUser2026!`,
holds one list and exists so user isolation can be tested: signed in as that
account, the first account's list ids must return 404.

## Tests

The `database` and `backend-on-mysql` jobs in `.github/workflows/ci.yml`
apply both files to a `mysql:8` service container on every push, then assert:

- `schema.sql` and `seed.sql` are both safe to re-run
- the seed produces the row counts documented above
- `state`, `due_date`, `position` and `created_at` keep their expected column types
- the four `ix_*` index names still match the Alembic migrations
- email comparison matches PostgreSQL: an exact duplicate is rejected, a
  case variant is a separate account
- every list is numbered `0..n-1` with no duplicate positions
- the MySQL form of the `position` backfill produces the same order as the
  PostgreSQL one in the Alembic migration
- one account cannot see another's lists
- deleting a user cascades to exactly their own lists and items
- `alembic upgrade head` runs clean on MySQL, and leaves `users.email`
  case-sensitive
- the Alembic migrations and `schema.sql` produce the same tables and column
  types
- the live FastAPI app works against both, through signup, login, lists, items,
  due dates, drag-and-drop reorder and cross-user isolation

These were also run by hand against MySQL 8.4.9 before the workflow was added.
