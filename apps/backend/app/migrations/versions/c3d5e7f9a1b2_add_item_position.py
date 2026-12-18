"""Add a per-list position to todo items so they can be reordered."""

import sqlalchemy as sa
from alembic import op

revision = "c3d5e7f9a1b2"
down_revision = "7b1c459f2d6a"
branch_labels = None
depends_on = None

# Rank each list's items by id, 0-based, to use as the starting order.
_RANKED = (
    "SELECT id, ROW_NUMBER() OVER (PARTITION BY list_id ORDER BY id) - 1 AS pos FROM todos"
)


def upgrade() -> None:
    op.add_column("todos", sa.Column("position", sa.Integer(), nullable=False, server_default="0"))
    # Keep the existing order (by id) as the starting order within each list.
    # PostgreSQL spells this UPDATE ... FROM; MySQL has no such syntax and needs
    # a multi-table UPDATE ... JOIN instead. Both set the same values.
    if op.get_bind().dialect.name == "mysql":
        op.execute(
            f"UPDATE todos AS t JOIN ({_RANKED}) AS r ON t.id = r.id SET t.position = r.pos"
        )
    else:
        op.execute(
            f"UPDATE todos SET position = r.pos FROM ({_RANKED}) AS r WHERE todos.id = r.id"
        )


def downgrade() -> None:
    op.drop_column("todos", "position")
