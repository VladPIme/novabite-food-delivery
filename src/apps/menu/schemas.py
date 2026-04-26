from pydantic import BaseModel, Field, field_validator


class MenuItemCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    description: str = Field(min_length=2, max_length=500)
    category: str = Field(min_length=2, max_length=100)
    price: float = Field(gt=0)
    is_available: bool = True
    image_url: str | None = Field(default=None, max_length=500)

    @field_validator("image_url")
    @classmethod
    def image_url_must_be_local_upload(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        if not v.startswith("/static/uploads/menu/"):
            raise ValueError("image_url must be a path from POST /api/menu/upload-image or POST /api/menu/images")
        return v


class MenuItemRead(BaseModel):
    id: int
    name: str
    description: str
    category: str
    price: float
    is_available: bool
    image_url: str | None = None

    model_config = {"from_attributes": True}


class MenuItemUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = Field(default=None, min_length=2, max_length=500)
    category: str | None = Field(default=None, min_length=2, max_length=100)
    price: float | None = Field(default=None, gt=0)
    is_available: bool | None = None
    image_url: str | None = Field(default=None, max_length=500)

    @field_validator("image_url")
    @classmethod
    def image_url_must_be_local_upload_update(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        if not v.startswith("/static/uploads/menu/"):
            raise ValueError("image_url must be a path from POST /api/menu/upload-image or POST /api/menu/images")
        return v
