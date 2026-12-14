# Todo Warmup Backend

FastAPI backend for the Todo Warmup app, containerized with Podman.

## Tech stack

- Python 3.14
- [FastAPI](https://fastapi.tiangolo.com/) (`fastapi[standard]`)
- Podman / podman-compose

## Project structure

```
.
├── app/backend/app/
│   ├── main.py            # FastAPI application
│   └── requirements.txt   # Python dependencies
├── Containerfile          # Multi-stage image build
├── podman-compose.yml     # Local dev setup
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

| Variable       | Default                 | Description                          |
| -------------- | ----------------------- | ------------------------------------ |
| `CORS_ORIGINS` | `http://localhost:5020` | Allowed origin(s) for the frontend   |
| `PORT`         | `8040`                  | Port used by the production image    |

## API endpoints

| Method | Path      | Description                  |
| ------ | --------- | ---------------------------- |
| GET    | `/`       | Welcome message              |
| GET    | `/health` | Health check (`{"status": "ok"}`) |

Interactive docs are available at <http://localhost:8040/docs> while the server is running.

## Production image

```bash
podman build -t todo-warmup-backend -f Containerfile .
podman run -p 8040:8040 todo-warmup-backend
```

The image runs as a non-root user and starts the app with `fastapi run`.

## Status

Early stage. Compose runs Postgres and the API on the shared `app-net` network; the API waits for Postgres to be healthy, then runs `alembic upgrade head` on startup.
