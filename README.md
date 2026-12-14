# Todo Warmup — Frontend

React + Vite frontend for the ATF Todo Warmup app. Talks to the FastAPI backend in `VRESH2026/todo_warmup_backend`.

## Features
- Sign up, log in, log out; session survives refresh (token in localStorage); signed-out users are sent to `/login`
- Clear errors for empty fields, wrong credentials, duplicate accounts and login lockout
- Lists: create, rename, delete (with confirmation); each shows its open-item count
- Items: add, edit, mark done / not done, delete; done items are struck through and moved to the bottom
- Extras: All / Open / Done filter, "Clear completed", automatic dark mode, keyboard friendly, mobile-first

## Run locally
Requires Node 18+ and the backend running on `http://localhost:8040`.

```bash
npm install
cp .env.example .env     # set BACKEND_URL if the backend is elsewhere
npm run dev              # http://localhost:5030
```

All API calls go to `/api/*` on the frontend's own address. In dev, Vite proxies them to `BACKEND_URL`; in production, `vercel.json` rewrites them to the deployed backend. The browser never makes a cross-origin call, so no CORS setup is needed.

## Deploy (Vercel)
1. In `vercel.json`, replace `REPLACE-WITH-BACKEND-URL` with the backend's host (e.g. `todo-api.onrender.com`).
2. Import this repo in Vercel (framework: Vite). Build `npm run build`, output `dist`.

## Known issues
- Open counts on the lists page are computed in the browser (one request per list) because the backend's `item_count` counts all items.
