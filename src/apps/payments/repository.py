from sqlalchemy import select
from sqlalchemy.orm import Session

from src.apps.payments.models import Payment


class PaymentRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_idempotency_key(self, key: str) -> Payment | None:
        return self.db.scalar(select(Payment).where(Payment.idempotency_key == key))

    def get_by_order_id(self, order_id: int) -> Payment | None:
        return self.db.scalar(select(Payment).where(Payment.order_id == order_id))

    def create(self, payment: Payment) -> Payment:
        self.db.add(payment)
        self.db.commit()
        self.db.refresh(payment)
        return payment
