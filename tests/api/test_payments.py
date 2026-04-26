from tests.support import create_user, seed_admin_customer_menu


def _place_order(client, customer_h: dict[str, str], item_id: int) -> int:
    response = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 1}]},
        headers=customer_h,
    )
    assert response.status_code == 201
    return response.json()["id"]


def test_payment_order_not_found(client, db):
    _, customer_h, _ = seed_admin_customer_menu(client, db)
    response = client.post(
        "/api/payments",
        json={"order_id": 99999, "idempotency_key": "pay_nf_00001", "should_fail": False},
        headers=customer_h,
    )
    assert response.status_code == 404


def test_payment_second_attempt_same_order_returns_same_record(client, db):
    _, customer_h, item_id = seed_admin_customer_menu(client, db)
    oid = _place_order(client, customer_h, item_id)
    first = client.post(
        "/api/payments",
        json={"order_id": oid, "idempotency_key": "pay_dup_a_0001", "should_fail": False},
        headers=customer_h,
    )
    assert first.status_code == 201
    second = client.post(
        "/api/payments",
        json={"order_id": oid, "idempotency_key": "pay_dup_b_0002", "should_fail": False},
        headers=customer_h,
    )
    assert second.status_code == 201
    assert second.json()["id"] == first.json()["id"]


def test_payment_idempotency_same_key_returns_same(client, db):
    _, customer_h, item_id = seed_admin_customer_menu(client, db)
    oid = _place_order(client, customer_h, item_id)
    key = "idem_same_key_01"
    first = client.post(
        "/api/payments",
        json={"order_id": oid, "idempotency_key": key, "should_fail": False},
        headers=customer_h,
    )
    assert first.status_code == 201
    second = client.post(
        "/api/payments",
        json={"order_id": oid, "idempotency_key": key, "should_fail": False},
        headers=customer_h,
    )
    assert second.status_code == 201
    assert second.json()["id"] == first.json()["id"]


def test_payment_should_fail_persists_failed(client, db):
    _, customer_h, item_id = seed_admin_customer_menu(client, db)
    oid = _place_order(client, customer_h, item_id)
    response = client.post(
        "/api/payments",
        json={"order_id": oid, "idempotency_key": "pay_fail_0001", "should_fail": True},
        headers=customer_h,
    )
    assert response.status_code == 201
    assert response.json()["status"] == "FAILED"


def test_payment_cannot_pay_order_in_cooking_without_prior_success(client, db):
    admin_h, customer_h, item_id = seed_admin_customer_menu(client, db)
    oid = _place_order(client, customer_h, item_id)
    client.patch(f"/api/orders/{oid}/status/PAID", headers=admin_h)
    client.patch(f"/api/orders/{oid}/status/COOKING", headers=admin_h)
    response = client.post(
        "/api/payments",
        json={"order_id": oid, "idempotency_key": "pay_cook_0001", "should_fail": False},
        headers=customer_h,
    )
    assert response.status_code == 409


def test_payment_requires_auth(client, db):
    create_user(db, email="c@example.com", role="customer")
    response = client.post(
        "/api/payments",
        json={"order_id": 1, "idempotency_key": "pay_auth_0001", "should_fail": False},
    )
    assert response.status_code == 401


def test_failed_payment_then_retry_returns_same_failed_row(client, db):
    """Failed payment is stored; another attempt returns the same payment row."""
    _, customer_h, item_id = seed_admin_customer_menu(client, db)
    oid = _place_order(client, customer_h, item_id)
    fail = client.post(
        "/api/payments",
        json={"order_id": oid, "idempotency_key": "pay_mix_0001", "should_fail": True},
        headers=customer_h,
    )
    assert fail.status_code == 201
    retry = client.post(
        "/api/payments",
        json={"order_id": oid, "idempotency_key": "pay_mix_0002", "should_fail": False},
        headers=customer_h,
    )
    assert retry.status_code == 201
    assert retry.json()["id"] == fail.json()["id"]
    assert retry.json()["status"] == "FAILED"
