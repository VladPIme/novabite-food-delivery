from src.apps.users.models import User
from src.core.security import hash_password


def get_headers(client, email: str, password: str) -> dict[str, str]:
    response = client.post("/api/users/login", json={"email": email, "password": password})
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_order_to_payment_smoke(client, db):
    admin = User(
        email="admin@example.com",
        full_name="Admin User",
        password_hash=hash_password("strongpass123"),
        role="admin",
    )
    customer = User(
        email="customer@example.com",
        full_name="Customer User",
        password_hash=hash_password("strongpass123"),
        role="customer",
    )
    db.add_all([admin, customer])
    db.commit()

    admin_headers = get_headers(client, "admin@example.com", "strongpass123")
    customer_headers = get_headers(client, "customer@example.com", "strongpass123")

    item_response = client.post(
        "/api/menu",
        json={
            "name": "Sushi",
            "description": "Philadelphia",
            "category": "main",
            "price": 14.5,
            "is_available": True,
        },
        headers=admin_headers,
    )
    assert item_response.status_code == 201
    item_id = item_response.json()["id"]

    order_response = client.post(
        "/api/orders",
        json={"items": [{"menu_item_id": item_id, "quantity": 2}]},
        headers=customer_headers,
    )
    assert order_response.status_code == 201
    order_id = order_response.json()["id"]
    assert order_response.json()["status"] == "NEW"

    payment_response = client.post(
        "/api/payments",
        json={
            "order_id": order_id,
            "idempotency_key": "smoke_payment_key_0001",
            "should_fail": False,
        },
        headers=customer_headers,
    )
    assert payment_response.status_code == 201
    assert payment_response.json()["status"] == "SUCCESS"

    # Repeated payment attempt for the same order should be safe and not 500.
    repeated_payment_response = client.post(
        "/api/payments",
        json={
            "order_id": order_id,
            "idempotency_key": "smoke_payment_key_0002",
            "should_fail": False,
        },
        headers=customer_headers,
    )
    assert repeated_payment_response.status_code == 201
    assert repeated_payment_response.json()["id"] == payment_response.json()["id"]
