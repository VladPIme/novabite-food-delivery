from tests.support import auth_headers, create_user


def test_register_duplicate_email_409(client, db):
    create_user(db, email="dup@example.com", role="customer")
    response = client.post(
        "/api/users/register",
        json={
            "email": "dup@example.com",
            "full_name": "Dup",
            "password": "strongpass123",
            "role": "customer",
        },
    )
    assert response.status_code == 409


def test_login_wrong_password_401(client, db):
    create_user(db, email="u@example.com", role="customer")
    response = client.post(
        "/api/users/login",
        json={"email": "u@example.com", "password": "wrongpassword"},
    )
    assert response.status_code == 401


def test_login_unknown_user_401(client, db):
    response = client.post(
        "/api/users/login",
        json={"email": "nobody@example.com", "password": "strongpass123"},
    )
    assert response.status_code == 401


def test_protected_route_without_token_401(client, db):
    create_user(db, email="c@example.com", role="customer")
    response = client.get("/api/users/me")
    assert response.status_code == 401


def test_invalid_token_401(client, db):
    response = client.get("/api/users/me", headers={"Authorization": "Bearer invalid.token.here"})
    assert response.status_code == 401


def test_me_returns_profile(client, db):
    create_user(db, email="me@example.com", role="admin")
    headers = auth_headers(client, "me@example.com")
    response = client.get("/api/users/me", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["email"] == "me@example.com"
    assert body["role"] == "admin"
