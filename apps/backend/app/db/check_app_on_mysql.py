"""Drive the real FastAPI app against MySQL and check it behaves.

The unit tests run on SQLite, so nothing else exercises the application
against the database it is being ported to. This walks the endpoints that
touch the schema - including the drag-and-drop reorder - and fails loudly if
any of them disagree with apps/backend/app/db/schema.sql.

Run from apps/backend/app with APP_DATABASE_URL pointing at a MySQL database
that already has apps/backend/app/db/schema.sql applied.
"""
import os
import secrets
import sys

os.environ["DATABASE_URL"] = os.environ["APP_DATABASE_URL"]
os.environ.setdefault("SECRET_KEY", secrets.token_hex(32))

sys.path.insert(0, os.getcwd())

from fastapi.testclient import TestClient  # noqa: E402  (must follow the env vars)

from main import app  # noqa: E402

client = TestClient(app)
failures: list[str] = []


def check(label: str, condition: bool, detail: str = "") -> None:
    if condition:
        print(f"  ok   {label}")
    else:
        print(f"  FAIL {label} {detail}")
        failures.append(label)


print("auth")
email = f"check-{secrets.token_hex(4)}@example.com"
r = client.post("/auth/signup", json={"email": email, "password": "test-passphrase-123"})
check("signup returns 201", r.status_code == 201, r.text)
headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

r = client.post("/auth/signup", json={"email": email, "password": "test-passphrase-123"})
check("exact duplicate email returns 409", r.status_code == 409, r.text)

# PostgreSQL treats this as a different account. MySQL must agree, which is
# what the case-sensitive collation on users.email is for.
r = client.post("/auth/signup", json={"email": email.upper(), "password": "test-passphrase-123"})
check("case-variant email is a separate account (as on PostgreSQL)", r.status_code == 201, r.text)

r = client.post("/auth/login", json={"email": email, "password": "test-passphrase-123"})
check("login returns 200", r.status_code == 200, r.text)

r = client.post("/auth/login", json={"email": email, "password": "wrong-password"})
check("wrong password returns 401", r.status_code == 401, r.text)

print("lists")
r = client.post("/lists", json={"name": "Check list"}, headers=headers)
check("create list returns 201", r.status_code == 201, r.text)
list_id = r.json()["id"]

r = client.patch(f"/lists/{list_id}", json={"name": "Renamed"}, headers=headers)
check("rename list", r.status_code == 200 and r.json()["name"] == "Renamed", r.text)

print("items")
item_ids = []
for title in ("first", "second", "third"):
    r = client.post(f"/lists/{list_id}/items", json={"title": title}, headers=headers)
    check(f"add item {title!r}", r.status_code == 201, r.text)
    item_ids.append(r.json()["id"])

r = client.get(f"/lists/{list_id}/items", headers=headers)
titles = [i["title"] for i in r.json()]
check("items come back in insertion order", titles == ["first", "second", "third"], str(titles))
positions = [i["position"] for i in r.json()]
check("positions are 0,1,2", positions == [0, 1, 2], str(positions))

r = client.post(f"/lists/{list_id}/items", json={"title": "dated", "due_date": "2028-02-29"},
                headers=headers)
check("due date survives a round trip",
      r.status_code == 201 and r.json()["due_date"] == "2028-02-29", r.text)
dated_id = r.json()["id"]

r = client.patch(f"/lists/{list_id}/items/{item_ids[0]}", json={"state": "done"}, headers=headers)
check("mark done", r.status_code == 200 and r.json()["state"] == "done", r.text)

r = client.patch(f"/lists/{list_id}/items/{item_ids[0]}", json={"state": "open"}, headers=headers)
check("mark open again", r.status_code == 200 and r.json()["state"] == "open", r.text)

r = client.patch(f"/lists/{list_id}/items/{item_ids[0]}", json={"title": "edited"}, headers=headers)
check("edit title", r.status_code == 200 and r.json()["title"] == "edited", r.text)

print("drag and drop")
reversed_ids = list(reversed(item_ids)) + [dated_id]
r = client.put(f"/lists/{list_id}/items/order", json={"item_ids": reversed_ids}, headers=headers)
check("reorder returns 200", r.status_code == 200, r.text)
check("reorder returns the new order",
      [i["id"] for i in r.json()] == reversed_ids, str(r.json()))

# The important half: the new order must still be there on a fresh read.
r = client.get(f"/lists/{list_id}/items", headers=headers)
check("new order persisted to the database",
      [i["id"] for i in r.json()] == reversed_ids, str([i["id"] for i in r.json()]))
check("positions renumbered 0..n-1",
      [i["position"] for i in r.json()] == [0, 1, 2, 3], str([i["position"] for i in r.json()]))

r = client.put(f"/lists/{list_id}/items/order", json={"item_ids": item_ids}, headers=headers)
check("reorder with a missing id returns 409", r.status_code == 409, r.text)

print("isolation")
other = f"other-{secrets.token_hex(4)}@example.com"
r = client.post("/auth/signup", json={"email": other, "password": "test-passphrase-123"})
other_headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
r = client.get(f"/lists/{list_id}", headers=other_headers)
check("another user's list returns 404", r.status_code == 404, r.text)
r = client.put(f"/lists/{list_id}/items/order", json={"item_ids": reversed_ids},
               headers=other_headers)
check("another user cannot reorder your list", r.status_code == 404, r.text)
r = client.get(f"/lists/{list_id}/items/{dated_id}", headers=other_headers)
check("another user's item returns 404", r.status_code == 404, r.text)

print("cleanup")
r = client.delete(f"/lists/{list_id}/items/{dated_id}", headers=headers)
check("delete item", r.status_code == 200, r.text)
r = client.delete(f"/lists/{list_id}", headers=headers)
check("delete list", r.status_code == 200, r.text)
r = client.get(f"/lists/{list_id}", headers=headers)
check("deleted list is gone", r.status_code == 404, r.text)

print()
if failures:
    print(f"{len(failures)} check(s) failed: {', '.join(failures)}")
    sys.exit(1)
print("all checks passed against MySQL")
