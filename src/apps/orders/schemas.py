from pydantic import BaseModel, Field

from src.apps.orders.models import OrderStatus


class OrderItemCreate(BaseModel):
    menu_item_id: int
    quantity: int = Field(gt=0, le=100)


class OrderCreate(BaseModel):
    items: list[OrderItemCreate] = Field(min_length=1)


class OrderItemRead(BaseModel):
    id: int
    menu_item_id: int
    quantity: int
    unit_price: float

    model_config = {"from_attributes": True}


class OrderRead(BaseModel):
    id: int
    user_id: int
    total_amount: float
    status: OrderStatus
    items: list[OrderItemRead]
    customer_email: str | None = None
    customer_full_name: str | None = None
    customer_phone: str | None = None
    customer_delivery_address: str | None = None

    model_config = {"from_attributes": True}
