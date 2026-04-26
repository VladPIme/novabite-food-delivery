from fastapi import APIRouter

from src.apps.menu.router import router as menu_router
from src.apps.orders.router import router as orders_router
from src.apps.payments.router import router as payments_router
from src.apps.users.router import router as users_router

api_router = APIRouter()
api_router.include_router(users_router, prefix="/users", tags=["users"])
api_router.include_router(menu_router, prefix="/menu", tags=["menu"])
api_router.include_router(orders_router, prefix="/orders", tags=["orders"])
api_router.include_router(payments_router, prefix="/payments", tags=["payments"])
