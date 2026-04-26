from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.apps.menu.repository import MenuRepository
from src.apps.orders.models import OrderStatus
from src.apps.orders.repository import OrderRepository
from src.apps.orders.schemas import OrderCreate, OrderRead
from src.apps.orders.service import OrderService
from src.apps.users.models import User
from src.core.deps import get_current_user, require_admin
from src.db.session import get_db
from src.services.message_bus import MessageBus

router = APIRouter()


def build_service(db: Session) -> OrderService:
    return OrderService(
        repository=OrderRepository(db),
        menu_repository=MenuRepository(db),
        bus=MessageBus(),
    )


@router.post("", response_model=OrderRead, status_code=201)
def create_order(
    payload: OrderCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return build_service(db).create_order(user.id, payload)


@router.get("", response_model=list[OrderRead])
def list_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return build_service(db).list_orders(user.id)


@router.get(
    "/all",
    response_model=list[OrderRead],
    dependencies=[Depends(require_admin)],
)
def list_all_orders(db: Session = Depends(get_db)):
    return build_service(db).list_all_orders()


@router.patch(
    "/{order_id}/status/{status_to}",
    response_model=OrderRead,
    dependencies=[Depends(require_admin)],
)
def update_order_status(order_id: int, status_to: OrderStatus, db: Session = Depends(get_db)):
    return build_service(db).update_status(order_id, status_to)
