"""add todo_lists and todos.list_id

Revision ID: c4a2d6e8f1b7
Revises: b3f1c2d4e5a6
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'c4a2d6e8f1b7'
down_revision: Union[str, Sequence[str], None] = 'b3f1c2d4e5a6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'todo_lists',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_todo_lists_user_id_users', ondelete='CASCADE'),
    )
    op.create_index(op.f('ix_todo_lists_user_id'), 'todo_lists', ['user_id'], unique=False)
    op.add_column('todos', sa.Column('list_id', sa.Integer(), nullable=True))
    op.create_index(op.f('ix_todos_list_id'), 'todos', ['list_id'], unique=False)
    op.create_foreign_key('fk_todos_list_id_todo_lists', 'todos', 'todo_lists', ['list_id'], ['id'], ondelete='CASCADE')


def downgrade() -> None:
    op.drop_constraint('fk_todos_list_id_todo_lists', 'todos', type_='foreignkey')
    op.drop_index(op.f('ix_todos_list_id'), table_name='todos')
    op.drop_column('todos', 'list_id')
    op.drop_index(op.f('ix_todo_lists_user_id'), table_name='todo_lists')
    op.drop_table('todo_lists')
