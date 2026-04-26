from fastapi import HTTPException, status

from src.apps.users.models import User
from src.apps.users.repository import UserRepository
from src.apps.users.schemas import UserCreate, UserProfileUpdate
from src.core.security import create_access_token, hash_password, verify_password


class UserService:
    def __init__(self, repository: UserRepository):
        self.repository = repository

    def register(self, payload: UserCreate) -> User:
        if self.repository.get_by_email(payload.email):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already exists")

        user = User(
            email=payload.email,
            full_name=payload.full_name,
            password_hash=hash_password(payload.password),
            role=payload.role,
        )
        return self.repository.create(user)

    def login(self, email: str, password: str) -> str:
        user = self.repository.get_by_email(email)
        if not user or not verify_password(password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials"
            )
        return create_access_token(str(user.id))

    def update_profile(self, user: User, payload: UserProfileUpdate) -> User:
        data = payload.model_dump(exclude_unset=True)
        if "phone" in data:
            user.phone = data["phone"]
        if "delivery_address" in data:
            user.delivery_address = data["delivery_address"]
        return self.repository.save(user)
