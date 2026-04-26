from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from src.apps.menu.images import save_menu_image_file
from src.apps.menu.repository import MenuRepository
from src.apps.menu.schemas import MenuItemCreate, MenuItemRead, MenuItemUpdate
from src.apps.menu.service import MenuService
from src.core.deps import require_admin
from src.db.session import get_db

router = APIRouter()


async def _save_uploaded_menu_image(file: UploadFile) -> dict[str, str]:
    data = await file.read()
    url = save_menu_image_file(file.content_type, data)
    return {"url": url}


@router.get("", response_model=list[MenuItemRead])
def list_menu(category: str | None = Query(default=None), db: Session = Depends(get_db)):
    service = MenuService(MenuRepository(db))
    return service.list_items(category=category)


@router.post(
    "/upload-image",
    dependencies=[Depends(require_admin)],
)
async def upload_menu_image(file: UploadFile = File(...)) -> dict[str, str]:
    return await _save_uploaded_menu_image(file)


@router.post(
    "/images",
    dependencies=[Depends(require_admin)],
)
async def upload_menu_image_alias(file: UploadFile = File(...)) -> dict[str, str]:
    """Alias for POST /upload-image (same multipart field `file`) for strict proxies or cached route tables."""
    return await _save_uploaded_menu_image(file)


@router.post(
    "", response_model=MenuItemRead, status_code=201, dependencies=[Depends(require_admin)]
)
def create_menu_item(payload: MenuItemCreate, db: Session = Depends(get_db)):
    service = MenuService(MenuRepository(db))
    return service.create_item(payload)


@router.patch(
    "/{item_id}",
    response_model=MenuItemRead,
    dependencies=[Depends(require_admin)],
)
def update_menu_item(item_id: int, payload: MenuItemUpdate, db: Session = Depends(get_db)):
    service = MenuService(MenuRepository(db))
    return service.update_item(item_id, payload)


@router.delete(
    "/{item_id}",
    status_code=204,
    dependencies=[Depends(require_admin)],
)
def delete_menu_item(item_id: int, db: Session = Depends(get_db)):
    service = MenuService(MenuRepository(db))
    service.delete_item(item_id)
