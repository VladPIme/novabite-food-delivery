import pytest

from src.apps.orders.models import OrderStatus
from src.apps.orders.service import ALLOWED_TRANSITIONS


@pytest.mark.parametrize(
    ("source", "target", "expected"),
    [
        (OrderStatus.NEW, OrderStatus.PAID, True),
        (OrderStatus.NEW, OrderStatus.DONE, False),
        (OrderStatus.PAID, OrderStatus.COOKING, True),
        (OrderStatus.DELIVERING, OrderStatus.DONE, True),
        (OrderStatus.CANCELLED, OrderStatus.PAID, False),
    ],
)
def test_order_status_transitions(source: OrderStatus, target: OrderStatus, expected: bool):
    assert (target in ALLOWED_TRANSITIONS[source]) is expected
