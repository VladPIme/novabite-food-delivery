from src.apps.orders.models import OrderStatus
from src.apps.orders.repository import OrderRepository
from src.apps.payments.models import Payment, PaymentStatus
from src.apps.payments.repository import PaymentRepository
from src.apps.payments.schemas import PaymentCreate
from src.services.message_bus import MessageBus


class PaymentService:
    def __init__(
        self,
        payment_repository: PaymentRepository,
        order_repository: OrderRepository,
        bus: MessageBus,
    ):
        self.payment_repository = payment_repository
        self.order_repository = order_repository
        self.bus = bus

    def process_payment(self, payload: PaymentCreate) -> Payment:
        existing = self.payment_repository.get_by_idempotency_key(payload.idempotency_key)
        if existing:
            return existing

        existing_for_order = self.payment_repository.get_by_order_id(payload.order_id)
        if existing_for_order:
            # Order payments are one-shot by design (unique order_id in payments table).
            # Returning the existing record keeps the endpoint idempotent for UI retries.
            return existing_for_order

        order = self.order_repository.get_by_id(payload.order_id)
        if not order:
            raise ValueError("Order not found")
        if order.status not in {OrderStatus.NEW, OrderStatus.PAID}:
            raise ValueError("Order cannot be paid in current state")

        payment_status = PaymentStatus.FAILED if payload.should_fail else PaymentStatus.SUCCESS
        payment = Payment(
            order_id=payload.order_id,
            idempotency_key=payload.idempotency_key,
            status=payment_status,
        )
        saved = self.payment_repository.create(payment)

        self.bus.publish(
            "payment_processed",
            {"order_id": payload.order_id, "payment_status": saved.status.value},
        )
        return saved
