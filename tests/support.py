from __future__ import annotations

from sqlalchemy.orm import Session

from src.apps.users.models import User
from src.core.security import hash_password


def create_user(db: Session, *, email: str, role: str, password: str = "strongpass123") -> User:
    user = User(
        email=email,
        full_name=f"{role} {email}",
        password_hash=hash_password(password),
        role=role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def auth_headers(client, email: str, password: str = "strongpass123") -> dict[str, str]:
    response = client.post("/api/users/login", json={"email": email, "password": password})
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def seed_admin_customer_menu(client, db: Session) -> tuple[dict[str, str], dict[str, str], int]:
    create_user(db, email="admin@example.com", role="admin")
    create_user(db, email="customer@example.com", role="customer")
    admin_h = auth_headers(client, "admin@example.com")
    customer_h = auth_headers(client, "customer@example.com")
    item = client.post(
        "/api/menu",
        json={
            "name": "Test Burger",
            "description": "Test",
            "category": "main",
            "price": 10.0,
            "is_available": True,
        },
        headers=admin_h,
    )
    assert item.status_code == 201
    return admin_h, customer_h, item.json()["id"]
