from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from src.apps.orders.models import Order
from src.apps.users.models import User


class OrderRepository:
    def __init__(self, db: Session):
        self.db = db

    def create(self, order: Order) -> Order:
        self.db.add(order)
        self.db.commit()
        self.db.refresh(order)
        return order

    def get_by_id(self, order_id: int) -> Order | None:
        query = select(Order).where(Order.id == order_id).options(selectinload(Order.items))
        return self.db.scalar(query)

    def save(self, order: Order) -> Order:
        self.db.add(order)
        self.db.commit()
        self.db.refresh(order)
        return order

    def list_by_user(self, user_id: int) -> list[Order]:
        query = (
            select(Order)
            .where(Order.user_id == user_id)
            .options(selectinload(Order.items))
            .order_by(Order.id.desc())
        )
        return list(self.db.scalars(query))

    def list_all(self) -> list[Order]:
        query = select(Order).options(selectinload(Order.items)).order_by(Order.id.desc())
        return list(self.db.scalars(query))

    def list_all_with_customer_info(self) -> list[tuple[Order, str, str, str | None, str | None]]:
        """Each order with user contact fields for admin dispatch."""
        stmt = (
            select(Order, User.email, User.full_name, User.phone, User.delivery_address)
            .join(User, Order.user_id == User.id)
            .options(selectinload(Order.items))
            .order_by(Order.id.desc())
        )
        rows = self.db.execute(stmt).all()
        return [
            (order, str(email), str(name), phone, addr)
            for order, email, name, phone, addr in rows
        ]
