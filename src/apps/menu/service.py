from fastapi import HTTPException, status

from src.apps.menu.models import MenuItem
from src.apps.menu.repository import MenuRepository
from src.apps.menu.schemas import MenuItemCreate, MenuItemUpdate


class MenuService:
    def __init__(self, repository: MenuRepository):
        self.repository = repository

    def list_items(self, category: str | None = None) -> list[MenuItem]:
        return self.repository.list_items(category=category)

    def create_item(self, payload: MenuItemCreate) -> MenuItem:
        item = MenuItem(**payload.model_dump())
        return self.repository.create(item)

    def update_item(self, item_id: int, payload: MenuItemUpdate) -> MenuItem:
        item = self.repository.get_by_id(item_id)
        if not item:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Menu item not found")
        for field, value in payload.model_dump(exclude_none=True).items():
            setattr(item, field, value)
        return self.repository.update(item)

    def delete_item(self, item_id: int) -> None:
        item = self.repository.get_by_id(item_id)
        if not item:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Menu item not found")
        self.repository.delete(item)
