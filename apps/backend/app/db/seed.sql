-- Todo Warmup - seed data
--
-- Creates the test account the brief requires judges to be given, with lists
-- and a mix of open and done items, plus a second account used only to prove
-- that one user cannot see another's data.
--
--   Judge account:  judge@example.com / JudgeDemo2026!
--   Second account: other@example.com / OtherUser2026!
--
-- These passwords are deliberately public - they exist so judges can log
-- straight in, and the accounts hold nothing but sample data.
--
-- Apply after apps/backend/app/db/schema.sql:
--   mysql --host=<host> --user=<user> --password <database> < apps/backend/app/db/seed.sql
--
-- Re-running is safe: each account is deleted first and the ON DELETE CASCADE
-- on todo_lists and todos clears its data, so the seed is idempotent.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

START TRANSACTION;

-- ------------------------------------------------------- judge account ----
DELETE FROM users WHERE email = 'judge@example.com';

-- bcrypt digest of 'JudgeDemo2026!', produced with the same bcrypt.hashpw()
-- and default gensalt() cost that core.security.hash_password uses.
INSERT INTO users (email, hashed_password, current_lab_index, is_admin, created_at)
VALUES ('judge@example.com',
        '$2b$12$E0veV82JayIIsIHNjuZtmuIPwGWs4qBTBHZzQmREFFEUYV3mHSst2',
        0, 0, UTC_TIMESTAMP(6));
SET @judge_id = LAST_INSERT_ID();

INSERT INTO todo_lists (name, user_id, created_at)
VALUES ('Getting started', @judge_id, UTC_TIMESTAMP(6));
SET @list_start = LAST_INSERT_ID();

INSERT INTO todo_lists (name, user_id, created_at)
VALUES ('Groceries', @judge_id, UTC_TIMESTAMP(6));
SET @list_food = LAST_INSERT_ID();

INSERT INTO todo_lists (name, user_id, created_at)
VALUES ('Work', @judge_id, UTC_TIMESTAMP(6));
SET @list_work = LAST_INSERT_ID();

-- Mixed open and done, so the strike-through and the open-count are both
-- visible the moment a judge logs in. `position` is the drag-and-drop order
-- within each list: 0-based and contiguous, which is what the reorder
-- endpoint writes back.
INSERT INTO todos (title, state, user_id, list_id, due_date, position, created_at) VALUES
  ('Tick this item off to see it move to the bottom', 'open', @judge_id, @list_start, NULL,         0, UTC_TIMESTAMP(6)),
  ('Rename a list with the Rename button',            'open', @judge_id, @list_start, NULL,         1, UTC_TIMESTAMP(6)),
  ('Add an item of your own',                         'open', @judge_id, @list_start, NULL,         2, UTC_TIMESTAMP(6)),
  ('Create an account',                              'done', @judge_id, @list_start, NULL,         3, UTC_TIMESTAMP(6)),
  ('Log in',                                          'done', @judge_id, @list_start, NULL,         4, UTC_TIMESTAMP(6));

INSERT INTO todos (title, state, user_id, list_id, due_date, position, created_at) VALUES
  ('Oat milk',      'open', @judge_id, @list_food, NULL,         0, UTC_TIMESTAMP(6)),
  ('Coffee beans',  'open', @judge_id, @list_food, NULL,         1, UTC_TIMESTAMP(6)),
  ('Tomatoes',      'done', @judge_id, @list_food, NULL,         2, UTC_TIMESTAMP(6));

-- One overdue and one upcoming date, so the overdue highlighting has
-- something to highlight.
INSERT INTO todos (title, state, user_id, list_id, due_date, position, created_at) VALUES
  ('Send the warm-up submission', 'open', @judge_id, @list_work, '2026-12-11', 0, UTC_TIMESTAMP(6)),
  ('Write the README',            'open', @judge_id, @list_work, '2026-12-19', 1, UTC_TIMESTAMP(6)),
  ('Book the demo slot',          'done', @judge_id, @list_work, '2026-12-14', 2, UTC_TIMESTAMP(6));

-- ------------------------------------------------ isolation test account ----
-- Exists so that "one user can never read another's data" can actually be
-- tested: log in as this account and try to open the judge account's list ids.
-- Every one of them must come back 404.
DELETE FROM users WHERE email = 'other@example.com';

INSERT INTO users (email, hashed_password, current_lab_index, is_admin, created_at)
VALUES ('other@example.com',
        '$2b$12$HdBPjpD.jiZnmaNi35NAnuWHr1mTnoKwWq3eMePUd7EmJc7nIFt1a',
        0, 0, UTC_TIMESTAMP(6));
SET @other_id = LAST_INSERT_ID();

INSERT INTO todo_lists (name, user_id, created_at)
VALUES ('Not yours', @other_id, UTC_TIMESTAMP(6));
SET @list_other = LAST_INSERT_ID();

INSERT INTO todos (title, state, user_id, list_id, due_date, position, created_at) VALUES
  ('If you can see this as judge@example.com, isolation is broken',
   'open', @other_id, @list_other, NULL, 0, UTC_TIMESTAMP(6));

COMMIT;

-- Expected after seeding: judge@example.com has 3 lists and 11 items
-- (7 open, 4 done); other@example.com has 1 list and 1 item.
SELECT u.email,
       COUNT(DISTINCT l.id)                          AS lists,
       COUNT(t.id)                                   AS items,
       SUM(t.state = 'open')                         AS open_items,
       SUM(t.state = 'done')                         AS done_items
  FROM users u
  LEFT JOIN todo_lists l ON l.user_id = u.id
  LEFT JOIN todos      t ON t.list_id = l.id
 WHERE u.email IN ('judge@example.com', 'other@example.com')
 GROUP BY u.email;
