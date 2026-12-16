"""Integration check for the additive migration and public item endpoints.

Run from the repository root with pytest and httpx installed.
"""
import importlib
import secrets
import sqlite3
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient


def test_due_dates_keep_existing_items_and_are_optional(tmp_path, monkeypatch):
    db_path = tmp_path / "todo-test.db"
    app_dir = Path(__file__).resolve().parents[1] / "apps" / "backend" / "app"
    monkeypatch.chdir(app_dir)
    monkeypatch.syspath_prepend(str(app_dir))
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("SECRET_KEY", secrets.token_hex(32))
    cfg = Config(str(app_dir / "alembic.ini"))
    command.upgrade(cfg, "ae92ca035038")
    with sqlite3.connect(db_path) as database:
        database.executescript("""
            INSERT INTO users (id, email, hashed_password, current_lab_index, created_at)
            VALUES (1, 'previous@example.org', 'unused', 0, '2020-01-01');
            INSERT INTO todo_lists (id, name, user_id, created_at)
            VALUES (1, 'Existing list', 1, '2020-01-01');
            INSERT INTO todos (id, title, list_id, user_id, created_at)
            VALUES (1, 'Existing item', 1, 1, '2020-01-01');
        """)
    command.upgrade(cfg, "head")
    with sqlite3.connect(db_path) as database:
        assert database.execute("SELECT title, due_date FROM todos WHERE id = 1").fetchone() == ("Existing item", None)

    with TestClient(importlib.import_module("main").app) as client:
        def sign_up(email):
            response = client.post("/auth/signup", json={"email": email, "password": "test-passphrase-123"})
            assert response.status_code == 201
            return {"Authorization": f"Bearer {response.json()['access_token']}"}

        headers = sign_up("owner@example.org")
        other = sign_up("other@example.org")
        response = client.post("/lists", json={"name": "My list"}, headers=headers)
        assert response.status_code == 201
        path = f"/lists/{response.json()['id']}/items"
        undated = client.post(path, json={"title": "Undated"}, headers=headers)
        assert undated.status_code == 201 and undated.json()["due_date"] is None
        dated = client.post(path, json={"title": "Dated", "due_date": "2028-02-29"}, headers=headers)
        assert dated.status_code == 201 and dated.json()["due_date"] == "2028-02-29"
        item = f"{path}/{dated.json()['id']}"
        assert client.get(item, headers=other).status_code == 404
        assert client.patch(item, json={"title": None}, headers=headers).status_code == 422
        for invalid in ("2027-02-29", "2027-02-28T00:00:00Z", 1835308800):
            assert client.patch(item, json={"due_date": invalid}, headers=headers).status_code == 422
        result = client.patch(item, json={"state": "done"}, headers=headers)
        assert result.status_code == 200 and result.json()["due_date"] == "2028-02-29"
        result = client.patch(item, json={"due_date": "2028-03-01"}, headers=headers)
        assert result.status_code == 200 and result.json()["due_date"] == "2028-03-01"
        result = client.patch(item, json={"due_date": None}, headers=headers)
        assert result.status_code == 200 and result.json()["due_date"] is None
        assert client.get(item, headers=headers).json()["due_date"] is None
