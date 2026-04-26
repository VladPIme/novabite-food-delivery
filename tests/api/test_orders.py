from tests.support import auth_headers, create_user, seed_admin_customer_menu


def test_list_orders_starts_empty(client, db):
    create_user(db, email="admin@example.com", role="admin")
    create_user(db, email="customer@example.com", role="customer")
    headers = auth_headers(client, "customer@example.com")
    response = client.get("/api/orders", headers=headers)
    assert response.status_code == 200
    assert response.json() == []


def test_customer_sees_only_own_orders(client, db):
    admin_h, customer_a_h, item_id = seed_admin_customer_menu(client, db)
    create_user(db, email="other@example.com", role="customer")
    customer_b_h = auth_headers(client, "other@example.com")

    order_a = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 1}]},
        headers=customer_a_h,
    )
    assert order_a.status_code == 201
    order_b = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 2}]},
        headers=customer_b_h,
    )
    assert order_b.status_code == 201

    list_a = client.get("/api/orders", headers=customer_a_h).json()
    list_b = client.get("/api/orders", headers=customer_b_h).json()
    assert len(list_a) == 1
    assert len(list_b) == 1
    assert list_a[0]["id"] == order_a.json()["id"]
    assert list_b[0]["id"] == order_b.json()["id"]


def test_customer_cannot_list_all_orders(client, db):
    seed_admin_customer_menu(client, db)
    customer_h = auth_headers(client, "customer@example.com")
    response = client.get("/api/orders/all", headers=customer_h)
    assert response.status_code == 403


def test_admin_list_all_orders(client, db):
    admin_h, customer_h, item_id = seed_admin_customer_menu(client, db)
    client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 1}]},
        headers=customer_h,
    )
    response = client.get("/api/orders/all", headers=admin_h)
    assert response.status_code == 200
    payload = response.json()
    assert len(payload) == 1
    row = payload[0]
    assert row["customer_email"] == "customer@example.com"
    assert row["customer_full_name"] == "customer customer@example.com"
    assert row.get("customer_phone") is None
    assert row.get("customer_delivery_address") is None


def test_create_order_unavailable_menu_item(client, db):
    admin_h, customer_h, _item_id = seed_admin_customer_menu(client, db)
    hidden = client.post(
        "/api/menu",
        json={
            "name": "Hidden",
            "description": "Not sold",
            "category": "side",
            "price": 1.0,
            "is_available": False,
        },
        headers=admin_h,
    )
    assert hidden.status_code == 201
    hid = hidden.json()["id"]
    response = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": hid, "quantity": 1}]},
        headers=customer_h,
    )
    assert response.status_code == 400
    assert "unavailable" in response.json()["detail"].lower()


def test_create_order_unknown_menu_item(client, db):
    _, customer_h, item_id = seed_admin_customer_menu(client, db)
    response = client.post(
        "/api/orders",
        json={
            "items": [
                {"menu_item_id": item_id, "quantity": 1},
                {"menu_item_id": 99999, "quantity": 1},
            ],
        },
        headers=customer_h,
    )
    assert response.status_code == 400


def test_create_order_empty_items_422(client, db):
    _, customer_h, _ = seed_admin_customer_menu(client, db)
    response = client.post("/api/orders", json={"items": []}, headers=customer_h)
    assert response.status_code == 422


def test_create_order_invalid_quantity_422(client, db):
    _, customer_h, item_id = seed_admin_customer_menu(client, db)
    response = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 0}]},
        headers=customer_h,
    )
    assert response.status_code == 422


def test_update_order_status_not_found(client, db):
    admin_h, _, _ = seed_admin_customer_menu(client, db)
    response = client.patch("/api/orders/99999/status/PAID", headers=admin_h)
    assert response.status_code == 404


def test_update_order_status_invalid_transition(client, db):
    admin_h, customer_h, item_id = seed_admin_customer_menu(client, db)
    order = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 1}]},
        headers=customer_h,
    )
    oid = order.json()["id"]
    r = client.patch(f"/api/orders/{oid}/status/DONE", headers=admin_h)
    assert r.status_code == 409


def test_update_order_status_success(client, db):
    admin_h, customer_h, item_id = seed_admin_customer_menu(client, db)
    order = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 1}]},
        headers=customer_h,
    )
    oid = order.json()["id"]
    r = client.patch(f"/api/orders/{oid}/status/PAID", headers=admin_h)
    assert r.status_code == 200
    assert r.json()["status"] == "PAID"


def test_customer_cannot_update_order_status(client, db):
    admin_h, customer_h, item_id = seed_admin_customer_menu(client, db)
    order = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 1}]},
        headers=customer_h,
    )
    oid = order.json()["id"]
    r = client.patch(f"/api/orders/{oid}/status/PAID", headers=customer_h)
    assert r.status_code == 403


def test_orders_require_auth(client, db):
    create_user(db, email="customer@example.com", role="customer")
    response = client.get("/api/orders")
    assert response.status_code == 401


def test_admin_sees_orders_across_users_in_all(client, db):
    admin_h, _, item_id = seed_admin_customer_menu(client, db)
    create_user(db, email="c2@example.com", role="customer")
    h2 = auth_headers(client, "c2@example.com")
    client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 1}]},
        headers=auth_headers(client, "customer@example.com"),
    )
    client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 1}]},
        headers=h2,
    )
    all_orders = client.get("/api/orders/all", headers=admin_h).json()
    assert len(all_orders) == 2
