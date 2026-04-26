from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from src.apps.orders.repository import OrderRepository
from src.apps.payments.repository import PaymentRepository
from src.apps.payments.schemas import PaymentCreate, PaymentRead
from src.apps.payments.service import PaymentService
from src.core.deps import get_current_user
from src.db.session import get_db
from src.services.message_bus import MessageBus

router = APIRouter()


@router.post(
    "", response_model=PaymentRead, status_code=201, dependencies=[Depends(get_current_user)]
)
def process_payment(payload: PaymentCreate, db: Session = Depends(get_db)):
    service = PaymentService(PaymentRepository(db), OrderRepository(db), MessageBus())
    try:
        return service.process_payment(payload)
    except ValueError as exc:
        detail = str(exc)
        status_code = 404 if "not found" in detail.lower() else 409
        raise HTTPException(status_code=status_code, detail=detail) from exc
