import math
import threading
import time

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.security import create_access_token, get_db, hash_password, verify_password
from db.models import User
from schemas import LoginRequest, SignupRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> TokenResponse:
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(email=payload.email, hashed_password=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)

    return TokenResponse(access_token=create_access_token(user.id))

MAX_LOGIN_ATTEMPTS = 3
LOCKOUT_SECONDS = 30

# email -> [failed_count, locked_until (monotonic seconds, 0 if not locked)]
# In-memory: resets on restart and is not shared between worker processes.
_login_failures: dict[str, list[float]] = {}
_login_failures_lock = threading.Lock()


def _check_lockout(email: str) -> None:
    with _login_failures_lock:
        entry = _login_failures.get(email)
        if entry is None or entry[1] == 0:
            return
        remaining = entry[1] - time.monotonic()
        if remaining > 0:
            retry_after = math.ceil(remaining)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed login attempts. Try again in {retry_after} seconds",
                headers={"Retry-After": str(retry_after)},
            )
        # Lockout expired: allow a fresh set of attempts.
        del _login_failures[email]


def _record_failure(email: str) -> None:
    with _login_failures_lock:
        entry = _login_failures.setdefault(email, [0, 0])
        entry[0] += 1
        if entry[0] >= MAX_LOGIN_ATTEMPTS:
            entry[1] = time.monotonic() + LOCKOUT_SECONDS


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    _check_lockout(payload.email)

    user = db.query(User).filter(User.email == payload.email).first()
    if user is None:
        _record_failure(payload.email)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No account exists for that email")
    if not verify_password(payload.password, user.hashed_password):
        _record_failure(payload.email)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect password")

    with _login_failures_lock:
        _login_failures.pop(payload.email, None)

    return TokenResponse(access_token=create_access_token(user.id))
