"""Store uploaded menu photos under static file mount."""

from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import HTTPException, status

ALLOWED_IMAGE_TYPES: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_BYTES = 2 * 1024 * 1024
UPLOAD_DIR = Path("frontend/static/uploads/menu")
PUBLIC_PREFIX = "/static/uploads/menu"


def ensure_menu_upload_dir() -> None:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def save_menu_image_file(content_type: str | None, data: bytes) -> str:
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Allowed types: image/jpeg, image/png, image/webp",
        )
    if len(data) > MAX_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Maximum upload size is 2 MB",
        )
    ensure_menu_upload_dir()
    ext = ALLOWED_IMAGE_TYPES[content_type]
    filename = f"{uuid.uuid4().hex}{ext}"
    path = UPLOAD_DIR / filename
    path.write_bytes(data)
    return f"{PUBLIC_PREFIX}/{filename}"
