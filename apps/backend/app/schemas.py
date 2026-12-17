from datetime import date, datetime
from typing import Annotated, Literal
from urllib.parse import urlparse

from pydantic import BaseModel, EmailStr, Field, field_validator

class SignupRequest(BaseModel):
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


class UserOut(BaseModel):
    id: int
    email: str
    current_lab_index: int
    is_admin: bool = False

    class Config:
        from_attributes = True


def validate_due_date(value: object) -> object:
    if value is None or (isinstance(value, str) and len(value) == 10 and value[4] == value[7] == "-"):
        return value
    raise ValueError("Use YYYY-MM-DD for a due date")


class ItemUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    state: Literal["open", "done"] | None = None
    due_date: date | None = None

    _validate_due_date = field_validator("due_date", mode="before")(validate_due_date)


class ItemOut(BaseModel):
    id: int
    list_id: int
    title: str
    state: str
    due_date: date | None
    position: int
    created_at: datetime

    model_config = {"from_attributes": True}


class MessageResponse(BaseModel):
    message: str


class ListCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class ListRename(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class ListOut(BaseModel):
    id: int
    name: str
    item_count: int
    created_at: datetime


class ListDetail(ListOut):
    items: list[ItemOut]


class ItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    state: Literal["open", "done"] = "open"
    due_date: date | None = None

    _validate_due_date = field_validator("due_date", mode="before")(validate_due_date)


class ItemOrder(BaseModel):
    item_ids: list[int]
