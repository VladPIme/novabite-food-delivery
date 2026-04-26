from fastapi import HTTPException, status

from src.apps.menu.repository import MenuRepository
from src.apps.orders.models import Order, OrderItem, OrderStatus
from src.apps.orders.repository import OrderRepository
from src.apps.orders.schemas import OrderCreate, OrderRead
from src.services.message_bus import MessageBus

ALLOWED_TRANSITIONS = {
    OrderStatus.NEW: {OrderStatus.PAID, OrderStatus.CANCELLED},
    OrderStatus.PAID: {OrderStatus.COOKING, OrderStatus.CANCELLED},
    OrderStatus.COOKING: {OrderStatus.DELIVERING, OrderStatus.CANCELLED},
    OrderStatus.DELIVERING: {OrderStatus.DONE, OrderStatus.CANCELLED},
    OrderStatus.DONE: set(),
    OrderStatus.CANCELLED: set(),
}


class OrderService:
    def __init__(
        self, repository: OrderRepository, menu_repository: MenuRepository, bus: MessageBus
    ):
        self.repository = repository
        self.menu_repository = menu_repository
        self.bus = bus

    def create_order(self, user_id: int, payload: OrderCreate) -> Order:
        order = Order(user_id=user_id, status=OrderStatus.NEW)
        total_amount = 0.0
        for item in payload.items:
            menu_item = self.menu_repository.get_by_id(item.menu_item_id)
            if not menu_item or not menu_item.is_available:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Menu item {item.menu_item_id} is unavailable",
                )
            total_amount += float(menu_item.price) * item.quantity
            order.items.append(
                OrderItem(
                    menu_item_id=menu_item.id,
                    quantity=item.quantity,
                    unit_price=menu_item.price,
                )
            )
        order.total_amount = total_amount
        saved = self.repository.create(order)
        self.bus.publish(
            "order_created", {"order_id": saved.id, "user_id": user_id, "total": total_amount}
        )
        return saved

    def update_status(self, order_id: int, status_to: OrderStatus) -> Order:
        order = self.repository.get_by_id(order_id)
        if not order:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
        if status_to not in ALLOWED_TRANSITIONS[order.status]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="Invalid status transition"
            )
        order.status = status_to
        return self.repository.save(order)

    def list_orders(self, user_id: int) -> list[Order]:
        return self.repository.list_by_user(user_id)

    def list_all_orders(self) -> list[OrderRead]:
        rows = self.repository.list_all_with_customer_info()
        out: list[OrderRead] = []
        for order, email, full_name, phone, delivery_address in rows:
            base = OrderRead.model_validate(order, from_attributes=True)
            out.append(
                base.model_copy(
                    update={
                        "customer_email": email or None,
                        "customer_full_name": full_name or None,
                        "customer_phone": phone,
                        "customer_delivery_address": delivery_address,
                    }
                )
            )
        return out
