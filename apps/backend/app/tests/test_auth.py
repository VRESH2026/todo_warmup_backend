from conftest import make_user
from routers import auth


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_signup_and_login(client):
    make_user(client)
    r = client.post("/auth/login", json={"email": "a@example.com", "password": "password123"})
    assert r.status_code == 200
    assert r.json()["token_type"] == "bearer"


def test_duplicate_signup_conflicts(client):
    make_user(client)
    r = client.post("/auth/signup", json={"email": "a@example.com", "password": "x"})
    assert r.status_code == 409


def test_invalid_email_rejected(client):
    r = client.post("/auth/signup", json={"email": "nope", "password": "x"})
    assert r.status_code == 422


def test_wrong_password_and_unknown_email_look_the_same(client):
    make_user(client)
    bad_pw = client.post("/auth/login", json={"email": "a@example.com", "password": "wrong"})
    unknown = client.post("/auth/login", json={"email": "zz@example.com", "password": "wrong"})
    assert bad_pw.status_code == unknown.status_code == 401
    assert bad_pw.json() == unknown.json()


def test_lockout_after_repeated_failures(client):
    make_user(client)
    for _ in range(auth.MAX_LOGIN_ATTEMPTS):
        assert client.post("/auth/login", json={"email": "a@example.com", "password": "bad"}).status_code == 401
    r = client.post("/auth/login", json={"email": "a@example.com", "password": "password123"})
    assert r.status_code == 429
    assert "Retry-After" in r.headers


def test_protected_route_requires_valid_token(client):
    assert client.get("/lists").status_code in (401, 403)
    assert client.get("/lists", headers={"Authorization": "Bearer garbage"}).status_code == 401
