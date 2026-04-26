import base64

from tests.support import auth_headers, create_user, seed_admin_customer_menu

# 1×1 transparent PNG
MIN_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def test_upload_image_admin_returns_url(client, db):
    create_user(db, email="admin@example.com", role="admin")
    admin_h = auth_headers(client, "admin@example.com")
    files = {"file": ("dish.png", MIN_PNG, "image/png")}
    response = client.post("/api/menu/upload-image", files=files, headers=admin_h)
    assert response.status_code == 200
    url = response.json()["url"]
    assert url.startswith("/static/uploads/menu/")
    assert url.endswith(".png")


def test_upload_image_alias_images_path(client, db):
    create_user(db, email="admin@example.com", role="admin")
    admin_h = auth_headers(client, "admin@example.com")
    files = {"file": ("dish2.png", MIN_PNG, "image/png")}
    response = client.post("/api/menu/images", files=files, headers=admin_h)
    assert response.status_code == 200
    assert response.json()["url"].startswith("/static/uploads/menu/")


def test_upload_image_forbidden_customer(client, db):
    _, customer_h, _ = seed_admin_customer_menu(client, db)
    files = {"file": ("dish.png", MIN_PNG, "image/png")}
    response = client.post("/api/menu/upload-image", files=files, headers=customer_h)
    assert response.status_code == 403


def test_create_menu_with_image_url(client, db):
    admin_h, _, _ = seed_admin_customer_menu(client, db)
    files = {"file": ("dish.png", MIN_PNG, "image/png")}
    url = client.post("/api/menu/upload-image", files=files, headers=admin_h).json()["url"]
    res = client.post(
        "/api/menu",
        json={
            "name": "Photo Pizza",
            "description": "With image",
            "category": "pizza",
            "price": 9.99,
            "is_available": True,
            "image_url": url,
        },
        headers=admin_h,
    )
    assert res.status_code == 201
    assert res.json()["image_url"] == url


def test_create_menu_rejects_external_image_url(client, db):
    admin_h, _, _ = seed_admin_customer_menu(client, db)
    res = client.post(
        "/api/menu",
        json={
            "name": "Bad Dish",
            "description": "Not allowed remote image",
            "category": "main",
            "price": 1.0,
            "is_available": True,
            "image_url": "https://evil.com/x.png",
        },
        headers=admin_h,
    )
    assert res.status_code == 422
