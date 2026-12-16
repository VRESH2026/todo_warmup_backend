import os
import tempfile

# Must be set before the app modules are imported (they read env at import time).
_db_dir = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_db_dir}/test.db"
os.environ["SECRET_KEY"] = "test-secret-key-that-is-at-least-32-chars-long"

import pytest
from fastapi.testclient import TestClient

from db.connection import Base, engine
from main import app
from routers import auth


@pytest.fixture(autouse=True)
def clean_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    auth._login_failures.clear()
    yield


@pytest.fixture
def client():
    return TestClient(app)


def make_user(client, email="a@example.com", password="password123"):
    r = client.post("/auth/signup", json={"email": email, "password": password})
    assert r.status_code == 201
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def auth_headers(client):
    return make_user(client)
