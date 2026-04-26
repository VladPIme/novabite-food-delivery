from tests.support import auth_headers, create_user


def test_put_me_contact_same_as_patch(client, db):
    create_user(db, email="put@example.com", role="customer")
    headers = auth_headers(client, "put@example.com")
    res = client.put(
        "/api/users/me",
        headers=headers,
        json={"phone": "+1 555 0200", "delivery_address": "99 Oak Rd"},
    )
    assert res.status_code == 200
    assert res.json()["phone"] == "+1 555 0200"
    assert res.json()["delivery_address"] == "99 Oak Rd"


def test_patch_me_contact(client, db):
    create_user(db, email="u@example.com", role="customer")
    headers = auth_headers(client, "u@example.com")
    res = client.patch(
        "/api/users/me",
        headers=headers,
        json={"phone": "+1 555 0100", "delivery_address": "42 Maple Ave, Apt 3"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["phone"] == "+1 555 0100"
    assert body["delivery_address"] == "42 Maple Ave, Apt 3"

    me = client.get("/api/users/me", headers=headers).json()
    assert me["phone"] == "+1 555 0100"
    assert me["delivery_address"] == "42 Maple Ave, Apt 3"


def test_patch_me_clears_optional_fields(client, db):
    create_user(db, email="v@example.com", role="customer")
    headers = auth_headers(client, "v@example.com")
    client.patch(
        "/api/users/me",
        headers=headers,
        json={"phone": "123", "delivery_address": "Here"},
    )
    res = client.patch(
        "/api/users/me",
        headers=headers,
        json={"phone": "", "delivery_address": "   "},
    )
    assert res.status_code == 200
    assert res.json()["phone"] is None
    assert res.json()["delivery_address"] is None


def test_patch_me_partial(client, db):
    create_user(db, email="w@example.com", role="customer")
    headers = auth_headers(client, "w@example.com")
    client.patch(
        "/api/users/me",
        headers=headers,
        json={"phone": "111", "delivery_address": "Old addr"},
    )
    res = client.patch(
        "/api/users/me",
        headers=headers,
        json={"delivery_address": "New addr only"},
    )
    assert res.status_code == 200
    assert res.json()["phone"] == "111"
    assert res.json()["delivery_address"] == "New addr only"
