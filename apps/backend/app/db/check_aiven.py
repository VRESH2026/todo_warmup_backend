"""Check the database connection from inside the container.

Connects with DATABASE_URL (the same way the app does), then prints the MySQL
version and whether the session is encrypted. Does not read or change any data.

    podman run --rm --env-file .env -e SECRET_KEY=x todo-backend \
        sh -c 'DATABASE_URL="$AIVEN_DATABASE_URL" python db/check_aiven.py'
"""
import os
import sys

sys.path.insert(0, os.getcwd())

from sqlalchemy import text  # noqa: E402

from db.connection import engine  # noqa: E402

with engine.connect() as conn:
    version = conn.execute(text("SELECT VERSION()")).scalar()
    cipher = conn.execute(text("SHOW SESSION STATUS LIKE 'Ssl_cipher'")).fetchone()
    database = conn.execute(text("SELECT DATABASE()")).scalar()

print(f"connected to database: {database}")
print(f"server version:        {version}")
print(f"tls cipher:            {cipher[1] if cipher and cipher[1] else 'NONE (not encrypted!)'}")
if not (cipher and cipher[1]):
    sys.exit(1)
