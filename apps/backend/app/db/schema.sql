-- Todo Warmup - MySQL 8 schema
--
-- A faithful MySQL translation of the Alembic migrations that currently
-- define the PostgreSQL database:
--   ae92ca035038_create_users_and_todos_tables.py
--   7b1c459f2d6a_add_item_due_date.py
--   c3d5e7f9a1b2_add_item_position.py
--   d4e6f8a0b2c3_mysql_email_collation.py
--
-- Table names, column names and index names match those migrations exactly, so
-- the existing SQLAlchemy models in apps/backend/app/db/models.py bind to this
-- schema without a single code change.
--
-- Apply with:
--   mysql --host=<host> --port=<port> --user=<user> --password <database> < apps/backend/app/db/schema.sql
--
-- Re-running this file on a database that already has the schema is safe: the
-- indexes are declared inside each CREATE TABLE, so IF NOT EXISTS covers them
-- too. (MySQL has no CREATE INDEX IF NOT EXISTS, so separate CREATE INDEX
-- statements would fail with errno 1061 on a second run.)
--
-- Verified against MySQL 8.4.9. See apps/backend/app/db/PORTING.md for the four behavioural
-- differences MySQL introduces.

SET NAMES utf8mb4;
-- Store and return UTC. The application writes timezone-aware UTC datetimes;
-- MySQL has no "timestamp with time zone", so the offset is not persisted and
-- every connection must agree that stored values are UTC. See PORTING.md.
SET time_zone = '+00:00';

-- ---------------------------------------------------------------- users ----
CREATE TABLE IF NOT EXISTS users (
  id                INT          NOT NULL AUTO_INCREMENT,
  -- Case-sensitive collation, so equality behaves as it does on PostgreSQL:
  -- Alice@x.com and alice@x.com are two different accounts. MySQL's default
  -- (utf8mb4_unicode_ci) is case-insensitive and would treat them as one,
  -- which means the two databases would disagree about what is a duplicate.
  email             VARCHAR(255) COLLATE utf8mb4_0900_as_cs NOT NULL,
  -- bcrypt digest from core.security.hash_password; 60 chars today, but 255
  -- matches the model and leaves room for a future move to Argon2id.
  hashed_password   VARCHAR(255) NOT NULL,
  -- DEFAULT 0 is added so plain INSERTs (seeds, manual fixes) work; the
  -- Alembic version has no default and relies on the ORM supplying one.
  current_lab_index INT          NOT NULL DEFAULT 0,
  -- BOOL is MySQL's alias for TINYINT(1); spelling it this way avoids the
  -- "integer display width is deprecated" warning MySQL 8.4 raises for an
  -- explicit TINYINT(1), and matches what SQLAlchemy emits for sa.Boolean.
  is_admin          BOOL         NOT NULL DEFAULT 0,
  created_at        DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  -- Named to match op.create_index(op.f('ix_users_email'), unique=True).
  -- Case-sensitive because of the collation on the column above, so it
  -- rejects exactly the duplicates PostgreSQL rejects and no others.
  UNIQUE KEY ix_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------- todo_lists ----
CREATE TABLE IF NOT EXISTS todo_lists (
  id         INT          NOT NULL AUTO_INCREMENT,
  name       VARCHAR(255) NOT NULL,
  -- The single source of ownership truth. Every list and item query filters
  -- on this, taken from the JWT's subject, never from the URL.
  user_id    INT          NOT NULL,
  created_at DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY ix_todo_lists_user_id (user_id),
  CONSTRAINT fk_todo_lists_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- todos ----
CREATE TABLE IF NOT EXISTS todos (
  id         INT                 NOT NULL AUTO_INCREMENT,
  title      VARCHAR(255)        NOT NULL,
  -- PostgreSQL builds a named enum type here; MySQL inlines the values. The
  -- accepted strings are identical, so the API contract is unchanged.
  state      ENUM('open','done') NOT NULL DEFAULT 'open',
  -- Denormalised owner. The API authorises through list_id -> todo_lists.user_id
  -- rather than reading this column.
  user_id    INT                 NOT NULL,
  list_id    INT                 NOT NULL,
  due_date   DATE                NULL DEFAULT NULL,
  -- Per-list display order for drag and drop, 0-based. The API orders by
  -- (position, id) and renumbers the whole list on reorder.
  position   INT                 NOT NULL DEFAULT 0,
  created_at DATETIME(6)         NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY ix_todos_user_id (user_id),
  KEY ix_todos_list_id (list_id),
  CONSTRAINT fk_todos_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_todos_list FOREIGN KEY (list_id)
    REFERENCES todo_lists (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
