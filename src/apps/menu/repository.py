from sqlalchemy import select
from sqlalchemy.orm import Session

from src.apps.menu.models import MenuItem


class MenuRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_items(self, category: str | None = None) -> list[MenuItem]:
        query = select(MenuItem)
        if category:
            query = query.where(MenuItem.category == category)
        return list(self.db.scalars(query))

    def get_by_id(self, item_id: int) -> MenuItem | None:
        return self.db.get(MenuItem, item_id)

    def create(self, item: MenuItem) -> MenuItem:
        self.db.add(item)
        self.db.commit()
        self.db.refresh(item)
        return item

    def update(self, item: MenuItem) -> MenuItem:
        self.db.add(item)
        self.db.commit()
        self.db.refresh(item)
        return item

    def delete(self, item: MenuItem) -> None:
        self.db.delete(item)
        self.db.commit()
