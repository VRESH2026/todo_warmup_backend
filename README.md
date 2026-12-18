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
│           ├── db/            # SQLAlchemy engine/session and models
│           ├── migrations/    # Alembic migrations
│           ├── schemas.py     # Pydantic request/response models
│           └── requirements.txt
├── podman-compose.yml         # MySQL + API + frontend on app-net
├── podman-compose.dev.yml     # Dev-only frontend with live reload (Vite)
└── .env.example
```

## Getting started

### With Podman (recommended)

From the repository root, copy `.env.example` to `.env` (`cp .env.example .env`, or `Copy-Item .env.example .env` in PowerShell). Replace `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` and `SECRET_KEY` with three different values, generated separately with `openssl rand -hex 32`. Then run:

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
