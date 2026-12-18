"""Pin users.email to a case-sensitive collation on MySQL.

PostgreSQL compares VARCHAR byte-for-byte, so Alice@x.com and alice@x.com are
two different accounts. MySQL's default collation is case-insensitive and
would treat them as one row, so without this the two databases disagree about
what counts as a duplicate: signup returns 409 on one and 201 on the other.

No-op on every other dialect, which keeps PostgreSQL and the SQLite used by
the tests exactly as they were.
"""
from alembic import op

revision = "d4e6f8a0b2c3"
down_revision = "c3d5e7f9a1b2"
branch_labels = None
depends_on = None

COLLATION = "utf8mb4_0900_as_cs"


def upgrade() -> None:
    if op.get_bind().dialect.name != "mysql":
        return
    op.execute(
        "ALTER TABLE users MODIFY email VARCHAR(255) "
        f"CHARACTER SET utf8mb4 COLLATE {COLLATION} NOT NULL"
    )


def downgrade() -> None:
    if op.get_bind().dialect.name != "mysql":
        return
    # Back to the server default, which is case-insensitive.
    op.execute("ALTER TABLE users MODIFY email VARCHAR(255) NOT NULL")
