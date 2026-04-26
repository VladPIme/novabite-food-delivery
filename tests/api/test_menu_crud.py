from tests.support import auth_headers, create_user, seed_admin_customer_menu


def test_menu_get_public_no_auth(client, db):
    create_user(db, email="admin@example.com", role="admin")
    admin_h = auth_headers(client, "admin@example.com")
    client.post(
        "/api/menu",
        json={
            "name": "Soup",
            "description": "Tomato",
            "category": "starter",
            "price": 5.5,
            "is_available": True,
        },
        headers=admin_h,
    )
    response = client.get("/api/menu")
    assert response.status_code == 200
    assert len(response.json()) == 1


def test_menu_filter_by_category(client, db):
    admin_h, _, _ = seed_admin_customer_menu(client, db)
    client.post(
        "/api/menu",
        json={
            "name": "Salad",
            "description": "Green",
            "category": "starter",
            "price": 4.0,
            "is_available": True,
        },
        headers=admin_h,
    )
    mains = client.get("/api/menu", params={"category": "main"}).json()
    starters = client.get("/api/menu", params={"category": "starter"}).json()
    assert len(mains) == 1
    assert len(starters) == 1
    assert mains[0]["category"] == "main"


def test_menu_patch_admin(client, db):
    admin_h, _, item_id = seed_admin_customer_menu(client, db)
    response = client.patch(
        f"/api/menu/{item_id}",
        json={"name": "Renamed Burger", "price": 11.0},
        headers=admin_h,
    )
    assert response.status_code == 200
    assert response.json()["name"] == "Renamed Burger"
    assert float(response.json()["price"]) == 11.0


def test_menu_patch_404(client, db):
    admin_h, _, _ = seed_admin_customer_menu(client, db)
    response = client.patch(
        "/api/menu/99999",
        json={"name": "Ghost"},
        headers=admin_h,
    )
    assert response.status_code == 404


def test_menu_patch_forbidden_for_customer(client, db):
    _, customer_h, item_id = seed_admin_customer_menu(client, db)
    response = client.patch(
        f"/api/menu/{item_id}",
        json={"name": "Hacked"},
        headers=customer_h,
    )
    assert response.status_code == 403


def test_menu_delete_admin_204(client, db):
    admin_h, _, item_id = seed_admin_customer_menu(client, db)
    response = client.delete(f"/api/menu/{item_id}", headers=admin_h)
    assert response.status_code == 204
    assert client.get("/api/menu").json() == []


def test_menu_delete_404(client, db):
    admin_h, _, _ = seed_admin_customer_menu(client, db)
    response = client.delete("/api/menu/99999", headers=admin_h)
    assert response.status_code == 404
