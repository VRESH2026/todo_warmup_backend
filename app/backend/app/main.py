from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import auth, lists

app = FastAPI(title="Todo Warmup")
app.include_router(auth.router)
app.include_router(lists.router)

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}

@app.get("/")
def home() -> dict[str, str]:
    return {"status": "Welcome to Todo Warmup!"}