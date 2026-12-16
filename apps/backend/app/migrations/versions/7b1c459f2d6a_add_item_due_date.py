"""Add an optional calendar due date to todo items."""

import sqlalchemy as sa
from alembic import op

revision = "7b1c459f2d6a"
down_revision = "ae92ca035038"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("todos", sa.Column("due_date", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("todos", "due_date")
