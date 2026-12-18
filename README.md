# Todo Warmup

Todo Warmup monorepo: a FastAPI backend (`apps/backend`) and a React/Vite frontend (`apps/frontend`), containerized with Podman.

## Features

- Sign up, log in, log out; the session survives a refresh (token in localStorage) and signed-out users are sent to `/login`
- Clear errors for empty fields, wrong credentials, duplicate accounts and login lockout
- Lists: create, rename, delete (with confirmation); each shows its open-item count
- Items: add, edit, mark done / not done, delete; done items are struck through and moved to the bottom
- Optional dates on items, with overdue open items highlighted
- Reorder items by drag and drop (or the up/down buttons); the order is saved per list
- All / Open / Done filter, "Clear completed", a saved System/Light/Dark theme, keyboard friendly, mobile-first

## Tech stack

**Backend**

- Python 3.14
- [FastAPI](https://fastapi.tiangolo.com/) (`fastapi[standard]`)
- MySQL 8 + SQLAlchemy + Alembic migrations
- JWT auth (PyJWT) with bcrypt password hashing

**Frontend**

- React + Vite, served by nginx in the container

**Tooling**

- Podman / podman-compose

## Project structure

```
.
├── apps/
│   ├── frontend/app/          # React + Vite UI, served by nginx in the container
│   └── backend/
│       ├── Containerfile      # Multi-stage image build
│       ├── .containerignore
│       └── app/
│           ├── main.py        # FastAPI app, CORS, router registration
│           ├── routers/
│           │   ├── auth.py    # /auth: signup, login (with lockout)
│           │   └── lists.py   # /lists: lists and their items
│           ├── core/          # config (env), security (JWT, bcrypt)
│           ├── db/
│           │   ├── connection.py          # SQLAlchemy engine and session
│           │   ├── models.py              # SQLAlchemy models
│           │   ├── schema.sql             # Full MySQL 8 schema in one file
│           │   ├── seed.sql               # Test accounts, lists and items
│           │   └── check_app_on_mysql.py  # Drives the live app against MySQL (CI)
│           ├── migrations/    # Alembic migrations
│           ├── schemas.py     # Pydantic request/response models
│           └── requirements.txt
├── .github/workflows/ci.yml   # CI, including the MySQL database jobs
├── podman-compose.yml         # MySQL + API + frontend on app-net
├── podman-compose.dev.yml     # Dev-only frontend with live reload (Vite)
└── .env.example
```

## Getting started

### With Podman (recommended)

**1. Create your `.env`.** From the repository root, copy the example file (`cp .env.example .env`, or `Copy-Item .env.example .env` in PowerShell).

**2. Create the database passwords.** There is no default: compose refuses to start until `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD` are set in `.env`. Generate a random value for each, plus one for `SECRET_KEY`, so you end up with three different values:

```bash
openssl rand -hex 32
# no openssl (e.g. Windows)? Python works anywhere:
python -c "import secrets; print(secrets.token_hex(32))"
```

Run the command three times and paste each result into `.env`:

```
MYSQL_PASSWORD=<first value>
MYSQL_ROOT_PASSWORD=<second value>
SECRET_KEY=<third value>
```

- `MYSQL_PASSWORD` is the password for the app's database user (`MYSQL_USER`, default `todo`). The API connects with it.
- `MYSQL_ROOT_PASSWORD` is the MySQL root password, used for administration only.
- Use hex values like the ones above. The password is placed inside the `DATABASE_URL`, so characters such as `@`, `:` or `/` would break the connection unless URL-encoded.
- Keep `.env` out of git; it holds your secrets.
- MySQL reads these passwords only the first time it creates its data volume. If you change them later, reset the database with `podman-compose down -v` (this deletes the data) and start again.

**3. Start everything:**

```bash
podman-compose up --build
```

This starts MySQL, the API and the frontend:

- Frontend: <http://localhost:5030>
- API: <http://localhost:8040> (docs at <http://localhost:8040/docs>)

The backend source directory is mounted into the container and the server runs with `--reload`, so code changes apply automatically. The frontend here is a production build, so rebuild it with `podman-compose up --build frontend` after changing it.

#### Frontend live reload (dev)

To see frontend changes immediately without rebuilding, use the dev compose file. It runs the Vite dev server with `apps/frontend/app` mounted into the container, and leaves the production setup untouched:

```bash
podman-compose -f podman-compose.yml -f podman-compose.dev.yml up db backend frontend-dev
```

Open <http://localhost:5030>. Edits to files in `apps/frontend/app/src` reload in the browser as you save. Notes:

- Name the services explicitly as above. This starts `frontend-dev` instead of the nginx `frontend`. Both use port 5030, so if the production `frontend` is already running, stop it first (`podman stop todo_warmup_backend_frontend_1`) or you will get a "address already in use" error.
- `npm ci` runs each time `frontend-dev` starts, so startup takes a little longer than the production image.
- Vite polls for file changes (`server.watch.usePolling` in `vite.config.js`) because file events don't reliably cross the container mount on Windows.
- After changing `package.json`, restart the `frontend-dev` container to install new dependencies.

### Without containers

Backend: Start MySQL 8 and create the database first (`apps/backend/app/db/schema.sql` can create the tables, or let Alembic do it). Set `DATABASE_URL` and `SECRET_KEY` in the terminal you will use for both Alembic and FastAPI. Compose reads the project `.env` automatically, but these commands need the variables in their environment.

```bash
cd apps/backend/app
python -m venv .venv
.venv\Scripts\activate        # Windows (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
alembic upgrade head
fastapi dev main.py --port 8040
```

Frontend (Node 18+), in a second terminal:

```bash
cd apps/frontend/app
npm install
cp .env.example .env     # set BACKEND_URL if the backend is not on http://localhost:8040
npm run dev              # http://localhost:5173
```

### How the frontend reaches the API

All API calls go to `/api/*` on the frontend's own address, so the browser never makes a cross-origin call:

- **Vite dev server:** proxies `/api/*` to `BACKEND_URL`.
- **Compose / container:** nginx forwards `/api/*` to `BACKEND_URL` (`http://backend:8040` in compose).
- **Vercel:** `apps/frontend/app/vercel.json` rewrites `/api/*` to the deployed backend.

CORS only matters if something calls the API directly from another origin.

## Configuration

Copy `.env.example` to `.env` and set the values. Compose refuses to start without `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` and `SECRET_KEY`.

| Variable                      | Default                 | Description                                                        |
| ----------------------------- | ----------------------- | ------------------------------------------------------------------ |
| `SECRET_KEY`                  | _required_              | JWT signing key, at least 32 chars, not `change-me...` (`openssl rand -hex 32`) |
| `DATABASE_URL`                | _required_              | MySQL URL (set by compose), e.g. `mysql+pymysql://todo:pw@db:3306/todo` |
| `MYSQL_USER` / `MYSQL_DATABASE` / `MYSQL_PASSWORD` / `MYSQL_ROOT_PASSWORD` | `todo` / `todo` / _required_ / _required_ | Database credentials used by compose |
| `CORS_ORIGINS`                | `http://localhost:5030,http://localhost:5173` | Comma-separated allowed frontend origin(s) (compose container and Vite dev server) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` (7 days)        | Lifetime of access tokens                                          |
| `DB_POOL_SIZE` / `DB_MAX_OVERFLOW` / `DB_POOL_RECYCLE_SECONDS` | `5` / `10` / `1800` | Connection pool tuning |
| `PORT`                        | `8040`                  | Port used by the production image                                  |

## API flow

1. **Sign up** (`POST /auth/signup`) or **log in** (`POST /auth/login`) with email and password. Both return `{"access_token": "...", "token_type": "bearer"}`.
2. Send the token on every `/lists` request: `Authorization: Bearer <access_token>`.
3. **Create a list**, then **add items** to it, **update** items (rename or mark `done`), and **delete** items or the list.

Notes:

- Each user only sees their own data. Another user's list or item returns `404`, not `403`.
- Login returns the same `401 Incorrect email or password` for an unknown email and a wrong password.
- After 3 failed logins for an email, further attempts return `429` with a `Retry-After` header for 30 seconds. This is in-memory and per process.
- Item `state` is `open` (default) or `done`.
- Missing, invalid or expired tokens return `401`.

## API endpoints

### Public

| Method | Path           | Description                                      |
| ------ | -------------- | ------------------------------------------------ |
| GET    | `/`            | Welcome message                                  |
| GET    | `/health`      | Health check (`{"status": "ok"}`)                |
| POST   | `/auth/signup` | Create account. Body: `email`, `password`. `201` with token, `409` if the email exists |
| POST   | `/auth/login`  | Log in. Body: `email`, `password`. `200` with token, `401` bad credentials, `429` locked out |

### Authenticated (Bearer token)

| Method | Path                            | Description                                              |
| ------ | ------------------------------- | -------------------------------------------------------- |
| POST   | `/lists`                        | Create a list. Body: `name`. `201`                       |
| GET    | `/lists`                        | List your lists, each with `item_count`                  |
| GET    | `/lists/{list_id}`              | One list with its `items`                                |
| PATCH  | `/lists/{list_id}`              | Rename a list. Body: `name`                              |
| DELETE | `/lists/{list_id}`              | Delete a list (and its items)                            |
| POST   | `/lists/{list_id}/items`        | Add an item. Body: `title`, optional `state` and `due_date`. `201`      |
| GET    | `/lists/{list_id}/items`        | List the items in a list                                 |
| GET    | `/lists/{list_id}/items/{item_id}` | Get one item                                          |
| PATCH  | `/lists/{list_id}/items/{item_id}` | Update `title`, `state`, or `due_date`; only the date can be null |
| DELETE | `/lists/{list_id}/items/{item_id}` | Delete an item                                        |

Names and titles are 1 to 255 characters. Due dates use `YYYY-MM-DD`. Omit the date in an update to keep it, or pass `null` to clear it.

Interactive docs are available at <http://localhost:8040/docs> while the server is running.

## Database (MySQL 8)

Everything about the database lives in `apps/backend/app/db`, beside the SQLAlchemy models and the engine that use it.

| File | Purpose |
|---|---|
| [`models.py`](apps/backend/app/db/models.py) | The SQLAlchemy models. |
| [`connection.py`](apps/backend/app/db/connection.py) | Engine and session setup, and the `DATABASE_URL` normalisation. |
| [`schema.sql`](apps/backend/app/db/schema.sql) | The whole schema in one file. Table, column and index names match the Alembic migrations exactly, so the models bind to it without a code change. |
| [`seed.sql`](apps/backend/app/db/seed.sql) | A test account with three lists and a mix of open and done items, plus a second account for testing user isolation. Idempotent. |
| [`check_app_on_mysql.py`](apps/backend/app/db/check_app_on_mysql.py) | Drives the live app against MySQL; run by CI. |

### Applying the schema and seed

From the repository root:

```bash
mysql --host=<host> --port=<port> --user=<user> --password <database> < apps/backend/app/db/schema.sql
mysql --host=<host> --port=<port> --user=<user> --password <database> < apps/backend/app/db/seed.sql
```

Both files are safe to run more than once.

Alembic remains the source of truth (`alembic upgrade head`); `schema.sql` serves as a reviewable statement of what the database ends up with, and as a way to provision one without a Python environment. If you provision from `schema.sql`, mark the migrations as already applied so Alembic does not try to create the tables a second time:

```bash
alembic stamp head
```

Do not run both against the same empty database.

### Tables

```
users ──< todo_lists ──< todos
```

| Table | Columns |
|---|---|
| `users` | `id`, `email`, `hashed_password`, `current_lab_index`, `is_admin`, `created_at` |
| `todo_lists` | `id`, `name`, `user_id`, `created_at` |
| `todos` | `id`, `title`, `state`, `user_id`, `list_id`, `due_date`, `position`, `created_at` |

`state` is `ENUM('open','done')`, matching the strings the API speaks. `created_at` is `DATETIME(6)`, which preserves the microsecond precision a Python `datetime` carries. `position` is the 0-based drag-and-drop order within a list; the API orders by `(position, id)` and renumbers the list on reorder.

`users.email` carries an explicit case-sensitive collation (`utf8mb4_0900_as_cs`), so addresses that differ only in case are separate accounts. MySQL's default collation would treat them as duplicates.

Ownership is carried by `todo_lists.user_id`. Items reach their owner through `todos.list_id -> todo_lists.user_id`, which is the relationship the API's `_get_owned()` check relies on.

### Test account

```
judge@example.com / JudgeDemo2026!
```

Three lists and eleven items (seven open, four done), including one overdue due date and one upcoming. A second account, `other@example.com / OtherUser2026!`, holds one list and exists so user isolation can be tested: signed in as that account, the first account's list ids must return 404.

### Database tests

The `database` and `backend-on-mysql` jobs in `.github/workflows/ci.yml` apply both files to a `mysql:8` service container on every push, then assert:

- `schema.sql` and `seed.sql` are both safe to re-run
- the seed produces the row counts documented above
- `state`, `due_date`, `position` and `created_at` keep their expected column types
- the four `ix_*` index names still match the Alembic migrations
- an exact duplicate email is rejected, and a case variant is a separate account
- every list is numbered `0..n-1` with no duplicate positions
- one account cannot see another's lists
- deleting a user cascades to exactly their own lists and items
- `alembic upgrade head` runs clean, and leaves `users.email` case-sensitive
- the Alembic migrations and `schema.sql` produce the same tables and column types
- the live FastAPI app works end to end: signup, login, lists, items, due dates, drag-and-drop reorder and cross-user isolation

## Production image

```bash
podman build -t todo-warmup-backend -f apps/backend/Containerfile apps/backend
podman run -p 8040:8040 todo-warmup-backend
```

The image runs as a non-root user and starts the app with `fastapi run`.

## Frontend image and deployment

The frontend image builds the app and serves it with nginx, which forwards `/api/*` to `BACKEND_URL` (default `https://todo-warmup-backend.onrender.com`). To build it on its own:

```bash
podman build -t todo-warmup-frontend apps/frontend/app
podman run -p 5030:80 -e BACKEND_URL=http://host.docker.internal:8040 todo-warmup-frontend
```

**Vercel:** import this repo, set the root directory to `apps/frontend/app`, framework Vite, build command `npm run build`, output `dist`. `vercel.json` points `/api/*` at `https://todo-warmup-backend.onrender.com`.

## Status

Compose runs MySQL, the API and the frontend on the shared `app-net` network (the frontend is at <http://localhost:5030> and proxies `/api` to the backend); the API waits for MySQL to be healthy, then runs `alembic upgrade head` on startup.
