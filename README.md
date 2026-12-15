# Todo Warmup — Frontend

React + Vite frontend. Talks to the FastAPI backend `VRESH2026/todo_warmup_backend`.

## Features
- Sign up, log in, log out; session survives refresh (token in localStorage); signed-out users are sent to `/login`
- Clear errors for empty fields, wrong credentials, duplicate accounts and login lockout
- Lists: create, rename, delete (with confirmation); each shows its open-item count
- Items: add, edit, mark done / not done, delete; done items are struck through and moved to the bottom
- Other: All / Open / Done filter, "Clear completed", automatic dark mode, keyboard friendly, mobile-first

## Run locally
Requires Node 18+. Backend `http://localhost:8040`.

```bash
npm install
cp .env.example .env     # set BACKEND_URL if the backend is elsewhere
npm run dev              # http://localhost:5030
```

All API calls - `/api/*` on the frontend's address. In dev, the Vite proxies them to `BACKEND_URL`. In production, the `vercel.json` rewrites them to the deployed backend.
So because the browser never makes a cross-origin call (CORS setup may not be needed.)

## Docker
```bash
docker compose up --build    # http://localhost:5030
```

The image builds the app and serves it with nginx. nginx forwards `/api/*` to `BACKEND_URL`, defaulting to the backend `https://todo-warmup-backend.onrender.com`. 

Backend Usage:
```bash
BACKEND_URL=http://host.docker.internal:8040 docker compose up --build
```

Without compose: `docker build -t todo-frontend .`, `docker run -p 5030:80 todo-frontend`.

## Deploy (Vercel)
1. `vercel.json` points `/api/*` at `https://todo-warmup-backend.onrender.com`.
2. Import this repo in Vercel (framework: Vite).
3. Build `npm run build` and output `dist`.
