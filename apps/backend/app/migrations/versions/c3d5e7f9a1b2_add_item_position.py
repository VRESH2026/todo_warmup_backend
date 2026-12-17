"""Add a per-list position to todo items so they can be reordered."""

import sqlalchemy as sa
from alembic import op

revision = "c3d5e7f9a1b2"
down_revision = "7b1c459f2d6a"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("todos", sa.Column("position", sa.Integer(), nullable=False, server_default="0"))
    # Keep the existing order (by id) as the starting order within each list.
    op.execute(
        "UPDATE todos SET position = r.pos FROM ("
        "SELECT id, ROW_NUMBER() OVER (PARTITION BY list_id ORDER BY id) - 1 AS pos FROM todos"
        ") AS r WHERE todos.id = r.id"
    )


def downgrade() -> None:
    op.drop_column("todos", "position")
