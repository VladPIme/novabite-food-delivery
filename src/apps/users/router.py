from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.apps.users.repository import UserRepository
from src.apps.users.schemas import (
    LoginRequest,
    TokenResponse,
    UserCreate,
    UserProfileUpdate,
    UserRead,
)
from src.apps.users.service import UserService
from src.core.deps import get_current_user
from src.db.session import get_db

router = APIRouter()


@router.post("/register", response_model=UserRead, status_code=201)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    service = UserService(UserRepository(db))
    return service.register(payload)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    service = UserService(UserRepository(db))
    token = service.login(payload.email, payload.password)
    return TokenResponse(access_token=token)


@router.get("/me", response_model=UserRead)
def me(user=Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserRead)
def update_me(
    payload: UserProfileUpdate,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    service = UserService(UserRepository(db))
    return service.update_profile(user, payload)


@router.put("/me", response_model=UserRead)
def update_me_put(
    payload: UserProfileUpdate,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Same semantics as PATCH (partial fields). Use PUT when intermediaries block PATCH."""
    service = UserService(UserRepository(db))
    return service.update_profile(user, payload)
