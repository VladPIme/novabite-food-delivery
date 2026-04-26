from sqlalchemy.orm import Session

from src.apps.users.models import User
from src.core.security import hash_password


def create_admin(db: Session) -> User:
    user = User(
        email="admin@example.com",
        full_name="Admin User",
        password_hash=hash_password("strongpass123"),
        role="admin",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def auth_header(client, email: str, password: str) -> dict[str, str]:
    response = client.post("/api/users/login", json={"email": email, "password": password})
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_register_and_login(client):
    payload = {
        "email": "user@example.com",
        "full_name": "Test User",
        "password": "strongpass123",
        "role": "customer",
    }
    register_response = client.post("/api/users/register", json=payload)
    assert register_response.status_code == 201

    login_response = client.post(
        "/api/users/login",
        json={"email": payload["email"], "password": payload["password"]},
    )
    assert login_response.status_code == 200
    assert "access_token" in login_response.json()


def test_menu_requires_admin(client, db):
    create_admin(db)
    customer_payload = {
        "email": "customer@example.com",
        "full_name": "Customer User",
        "password": "strongpass123",
        "role": "customer",
    }
    client.post("/api/users/register", json=customer_payload)
    customer_headers = auth_header(client, customer_payload["email"], customer_payload["password"])

    forbidden_response = client.post(
        "/api/menu",
        json={
            "name": "Pizza",
            "description": "Cheese pizza",
            "category": "main",
            "price": 12.5,
            "is_available": True,
        },
        headers=customer_headers,
    )
    assert forbidden_response.status_code == 403

    admin_headers = auth_header(client, "admin@example.com", "strongpass123")
    create_response = client.post(
        "/api/menu",
        json={
            "name": "Pizza",
            "description": "Cheese pizza",
            "category": "main",
            "price": 12.5,
            "is_available": True,
        },
        headers=admin_headers,
    )
    assert create_response.status_code == 201
