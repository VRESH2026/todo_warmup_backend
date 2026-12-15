# Todo Warmup Backend

FastAPI backend for the Todo Warmup app, containerized with Podman.

## Tech stack

- Python 3.14
- [FastAPI](https://fastapi.tiangolo.com/) (`fastapi[standard]`)
- PostgreSQL 16 + SQLAlchemy + Alembic migrations
- JWT auth (PyJWT) with bcrypt password hashing
- Podman / podman-compose

## Project structure

```
.
├── app/backend/app/
│   ├── main.py            # FastAPI app, CORS, router registration
│   ├── routers/
│   │   ├── auth.py        # /auth: signup, login (with lockout)
│   │   └── lists.py       # /lists: lists and their items
│   ├── core/              # config (env), security (JWT, bcrypt)
│   ├── db/                # SQLAlchemy engine/session and models
│   ├── migrations/        # Alembic migrations
│   ├── schemas.py         # Pydantic request/response models
│   └── requirements.txt   # Python dependencies
├── Containerfile          # Multi-stage image build
├── podman-compose.yml     # Postgres + API on app-net
├── .env.example
└── .containerignore
```

## Getting started

### With Podman (recommended)

```bash
podman-compose up --build
```

The API is served at <http://localhost:8040>. The source directory is mounted into the container and the server runs with `--reload`, so code changes apply automatically.

### Without containers

```bash
cd app/backend/app
python -m venv .venv
.venv\Scripts\activate        # Windows (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
fastapi dev main.py --port 8040
```

## Configuration

Copy `.env.example` to `.env` and set the values. Compose refuses to start without `POSTGRES_PASSWORD` and `SECRET_KEY`.

| Variable                      | Default                 | Description                                                        |
| ----------------------------- | ----------------------- | ------------------------------------------------------------------ |
| `SECRET_KEY`                  | _required_              | JWT signing key, at least 32 chars, not `change-me...` (`openssl rand -hex 32`) |
| `DATABASE_URL`                | _required_              | Postgres URL (set by compose); `postgres://` is mapped to psycopg 3 |
| `POSTGRES_USER` / `POSTGRES_DB` / `POSTGRES_PASSWORD` | `todo` / `todo` / _required_ | Database credentials used by compose |
| `CORS_ORIGINS`                | `http://localhost:5030` | Comma-separated allowed frontend origin(s)                         |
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
| POST   | `/lists/{list_id}/items`        | Add an item. Body: `title`, optional `state`. `201`      |
| GET    | `/lists/{list_id}/items`        | List the items in a list                                 |
| GET    | `/lists/{list_id}/items/{item_id}` | Get one item                                          |
| PATCH  | `/lists/{list_id}/items/{item_id}` | Update `title` and/or `state` (null not allowed, `422`) |
| DELETE | `/lists/{list_id}/items/{item_id}` | Delete an item                                        |

Names and titles are 1 to 255 characters.

Interactive docs are available at <http://localhost:8040/docs> while the server is running.

## Production image

```bash
podman build -t todo-warmup-backend -f Containerfile .
podman run -p 8040:8040 todo-warmup-backend
```

The image runs as a non-root user and starts the app with `fastapi run`.

## Status

Compose runs Postgres and the API on the shared `app-net` network; the API waits for Postgres to be healthy, then runs `alembic upgrade head` on startup.
