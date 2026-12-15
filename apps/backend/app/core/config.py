import os

SECRET_KEY = os.getenv("SECRET_KEY", "")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY must be set (e.g. `openssl rand -hex 32`); JWTs cannot be signed safely without it.")
# Enforced in every environment: a short or placeholder key makes JWTs forgeable.
if len(SECRET_KEY) < 32 or SECRET_KEY.lower().startswith("change-me"):
    raise RuntimeError("SECRET_KEY must be at least 32 characters and not a placeholder (`openssl rand -hex 32`).")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080"))

CORS_ORIGINS = [o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "http://localhost:5030,http://localhost:5173").split(",") if o.strip()]
