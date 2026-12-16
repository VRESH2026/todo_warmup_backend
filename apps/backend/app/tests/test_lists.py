from conftest import make_user


def test_list_crud(client, auth_headers):
    r = client.post("/lists", json={"name": "Groceries"}, headers=auth_headers)
    assert r.status_code == 201
    lid = r.json()["id"]
    assert r.json()["item_count"] == 0

    assert [l["name"] for l in client.get("/lists", headers=auth_headers).json()] == ["Groceries"]

    r = client.patch(f"/lists/{lid}", json={"name": "Food"}, headers=auth_headers)
    assert r.json()["name"] == "Food"

    assert client.delete(f"/lists/{lid}", headers=auth_headers).status_code == 200
    assert client.get(f"/lists/{lid}", headers=auth_headers).status_code == 404


def test_empty_list_name_rejected(client, auth_headers):
    assert client.post("/lists", json={"name": ""}, headers=auth_headers).status_code == 422


def test_item_lifecycle(client, auth_headers):
    lid = client.post("/lists", json={"name": "L"}, headers=auth_headers).json()["id"]
    r = client.post(f"/lists/{lid}/items", json={"title": "milk"}, headers=auth_headers)
    assert r.status_code == 201
    assert r.json()["state"] == "open"
    iid = r.json()["id"]

    r = client.patch(f"/lists/{lid}/items/{iid}", json={"state": "done"}, headers=auth_headers)
    assert r.json()["state"] == "done"

    detail = client.get(f"/lists/{lid}", headers=auth_headers).json()
    assert detail["item_count"] == 1 and detail["items"][0]["title"] == "milk"

    assert client.delete(f"/lists/{lid}/items/{iid}", headers=auth_headers).status_code == 200
    assert client.get(f"/lists/{lid}/items", headers=auth_headers).json() == []


def test_invalid_item_state_rejected(client, auth_headers):
    lid = client.post("/lists", json={"name": "L"}, headers=auth_headers).json()["id"]
    r = client.post(f"/lists/{lid}/items", json={"title": "x", "state": "bogus"}, headers=auth_headers)
    assert r.status_code == 422


def test_null_field_in_patch_rejected(client, auth_headers):
    lid = client.post("/lists", json={"name": "L"}, headers=auth_headers).json()["id"]
    iid = client.post(f"/lists/{lid}/items", json={"title": "x"}, headers=auth_headers).json()["id"]
    r = client.patch(f"/lists/{lid}/items/{iid}", json={"title": None}, headers=auth_headers)
    assert r.status_code == 422


def test_users_cannot_see_each_others_lists(client, auth_headers):
    lid = client.post("/lists", json={"name": "private"}, headers=auth_headers).json()["id"]
    other = make_user(client, email="b@example.com")

    assert client.get("/lists", headers=other).json() == []
    assert client.get(f"/lists/{lid}", headers=other).status_code == 404
    assert client.patch(f"/lists/{lid}", json={"name": "x"}, headers=other).status_code == 404
    assert client.delete(f"/lists/{lid}", headers=other).status_code == 404
    assert client.post(f"/lists/{lid}/items", json={"title": "x"}, headers=other).status_code == 404
