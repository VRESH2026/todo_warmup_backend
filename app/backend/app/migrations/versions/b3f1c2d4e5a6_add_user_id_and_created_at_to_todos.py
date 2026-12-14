"""add user_id and created_at to todos

Revision ID: b3f1c2d4e5a6
Revises: ae92ca035038
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'b3f1c2d4e5a6'
down_revision: Union[str, Sequence[str], None] = 'ae92ca035038'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add nullable first so existing rows survive, then backfill and tighten.
    op.add_column('todos', sa.Column('user_id', sa.Integer(), nullable=True))
    # Pre-existing todos have no owner: assign them to the earliest user.
    op.execute("UPDATE todos SET user_id = (SELECT MIN(id) FROM users) WHERE user_id IS NULL")
    # Only possible if there are todos but no users at all; they cannot be owned by anyone.
    op.execute("DELETE FROM todos WHERE user_id IS NULL")
    op.alter_column('todos', 'user_id', existing_type=sa.Integer(), nullable=False)
    op.add_column('todos', sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    op.create_index(op.f('ix_todos_user_id'), 'todos', ['user_id'], unique=False)
    op.create_foreign_key('fk_todos_user_id_users', 'todos', 'users', ['user_id'], ['id'], ondelete='CASCADE')


def downgrade() -> None:
    op.drop_constraint('fk_todos_user_id_users', 'todos', type_='foreignkey')
    op.drop_index(op.f('ix_todos_user_id'), table_name='todos')
    op.drop_column('todos', 'created_at')
    op.drop_column('todos', 'user_id')
