import json

from src.apps.menu.models import MenuItem
from src.apps.orders.models import Order, OrderItem, OrderStatus
from src.consumers.order_status_consumer import process_message


def test_payment_processed_event_updates_order_status(db):
    menu = MenuItem(
        name="Burger",
        description="Beef burger",
        category="main",
        price=10,
        is_available=True,
    )
    db.add(menu)
    db.commit()
    db.refresh(menu)

    order = Order(user_id=1, total_amount=20, status=OrderStatus.NEW)
    order.items.append(OrderItem(menu_item_id=menu.id, quantity=2, unit_price=10))
    db.add(order)
    db.commit()
    db.refresh(order)

    body = json.dumps(
        {
            "event_type": "payment_processed",
            "payload": {"order_id": order.id, "payment_status": "SUCCESS"},
        }
    ).encode("utf-8")
    process_message(body)

    db.refresh(order)
    assert order.status == OrderStatus.PAID


def test_payment_failed_event_cancels_order(db):
    menu = MenuItem(
        name="Soup",
        description="Hot",
        category="starter",
        price=5,
        is_available=True,
    )
    db.add(menu)
    db.commit()
    db.refresh(menu)

    order = Order(user_id=1, total_amount=5, status=OrderStatus.NEW)
    order.items.append(OrderItem(menu_item_id=menu.id, quantity=1, unit_price=5))
    db.add(order)
    db.commit()
    db.refresh(order)

    body = json.dumps(
        {
            "event_type": "payment_processed",
            "payload": {"order_id": order.id, "payment_status": "FAILED"},
        }
    ).encode("utf-8")
    process_message(body)

    db.refresh(order)
    assert order.status == OrderStatus.CANCELLED
