"""user delivery phone and address

Revision ID: 20260426_02
Revises: 20260426_01
Create Date: 2026-04-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260426_02"
down_revision: str | None = "20260426_01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("phone", sa.String(length=40), nullable=True))
    op.add_column("users", sa.Column("delivery_address", sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "delivery_address")
    op.drop_column("users", "phone")
