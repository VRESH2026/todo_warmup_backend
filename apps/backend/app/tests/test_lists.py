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


def test_due_date_can_be_removed(client, auth_headers):
    lid = client.post("/lists", json={"name": "L"}, headers=auth_headers).json()["id"]
    r = client.post(f"/lists/{lid}/items", json={"title": "x", "due_date": "2026-01-09"}, headers=auth_headers)
    iid = r.json()["id"]
    assert r.json()["due_date"] == "2026-01-09"

    r = client.patch(f"/lists/{lid}/items/{iid}", json={"due_date": None}, headers=auth_headers)
    assert r.status_code == 200 and r.json()["due_date"] is None
    assert client.get(f"/lists/{lid}/items/{iid}", headers=auth_headers).json()["due_date"] is None


def test_users_cannot_see_each_others_lists(client, auth_headers):
    lid = client.post("/lists", json={"name": "private"}, headers=auth_headers).json()["id"]
    other = make_user(client, email="b@example.com")

    assert client.get("/lists", headers=other).json() == []
    assert client.get(f"/lists/{lid}", headers=other).status_code == 404
    assert client.patch(f"/lists/{lid}", json={"name": "x"}, headers=other).status_code == 404
    assert client.delete(f"/lists/{lid}", headers=other).status_code == 404
    assert client.post(f"/lists/{lid}/items", json={"title": "x"}, headers=other).status_code == 404


def _ids(client, headers, lid):
    return [i["id"] for i in client.get(f"/lists/{lid}/items", headers=headers).json()]


def test_reorder_items(client, auth_headers):
    lid = client.post("/lists", json={"name": "L"}, headers=auth_headers).json()["id"]
    a, b, c = [client.post(f"/lists/{lid}/items", json={"title": t}, headers=auth_headers).json()["id"] for t in "abc"]
    assert _ids(client, auth_headers, lid) == [a, b, c]

    r = client.put(f"/lists/{lid}/items/order", json={"item_ids": [c, a, b]}, headers=auth_headers)
    assert r.status_code == 200 and [i["id"] for i in r.json()] == [c, a, b]
    assert _ids(client, auth_headers, lid) == [c, a, b]
    detail = client.get(f"/lists/{lid}", headers=auth_headers).json()
    assert [i["id"] for i in detail["items"]] == [c, a, b]

    d = client.post(f"/lists/{lid}/items", json={"title": "d"}, headers=auth_headers).json()["id"]
    assert _ids(client, auth_headers, lid) == [c, a, b, d]


def test_reorder_rejects_mismatched_ids(client, auth_headers):
    lid = client.post("/lists", json={"name": "L"}, headers=auth_headers).json()["id"]
    a, b = [client.post(f"/lists/{lid}/items", json={"title": t}, headers=auth_headers).json()["id"] for t in "ab"]
    for ids in ([a], [a, a], [a, b, 9999], []):
        assert client.put(f"/lists/{lid}/items/order", json={"item_ids": ids}, headers=auth_headers).status_code == 409
    assert _ids(client, auth_headers, lid) == [a, b]


def test_reorder_other_users_list_404(client, auth_headers):
    lid = client.post("/lists", json={"name": "L"}, headers=auth_headers).json()["id"]
    other = make_user(client, email="b@example.com")
    assert client.put(f"/lists/{lid}/items/order", json={"item_ids": []}, headers=other).status_code == 404
