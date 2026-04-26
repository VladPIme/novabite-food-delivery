from pydantic import BaseModel, Field

from src.apps.payments.models import PaymentStatus


class PaymentCreate(BaseModel):
    order_id: int
    idempotency_key: str = Field(min_length=8, max_length=100)
    should_fail: bool = False


class PaymentRead(BaseModel):
    id: int
    order_id: int
    idempotency_key: str
    status: PaymentStatus

    model_config = {"from_attributes": True}
