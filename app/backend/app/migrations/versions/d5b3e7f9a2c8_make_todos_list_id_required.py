"""make todos.list_id required (items always belong to a list)

Revision ID: d5b3e7f9a2c8
Revises: c4a2d6e8f1b7
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd5b3e7f9a2c8'
down_revision: Union[str, Sequence[str], None] = 'c4a2d6e8f1b7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Items created outside any list move into a per-user "Unsorted" list instead of being deleted.
    op.execute("""
        INSERT INTO todo_lists (name, user_id)
        SELECT DISTINCT 'Unsorted', user_id FROM todos WHERE list_id IS NULL
    """)
    op.execute("""
        UPDATE todos SET list_id = (
            SELECT MIN(l.id) FROM todo_lists l
            WHERE l.user_id = todos.user_id AND l.name = 'Unsorted'
        )
        WHERE list_id IS NULL
    """)
    op.alter_column('todos', 'list_id', existing_type=sa.Integer(), nullable=False)


def downgrade() -> None:
    op.alter_column('todos', 'list_id', existing_type=sa.Integer(), nullable=True)
