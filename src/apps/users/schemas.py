from pydantic import BaseModel, EmailStr, Field, field_validator


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    role: str = Field(default="customer", pattern="^(admin|customer)$")


class UserRead(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    phone: str | None = None
    delivery_address: str | None = None

    model_config = {"from_attributes": True}


class UserProfileUpdate(BaseModel):
    """Partial update for delivery contact (customers and staff)."""

    phone: str | None = Field(default=None, max_length=40)
    delivery_address: str | None = Field(default=None, max_length=500)

    @field_validator("phone", "delivery_address", mode="before")
    @classmethod
    def strip_blank(cls, v: object) -> object:
        if isinstance(v, str):
            s = v.strip()
            return s if s else None
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
