PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS business_hours (
  day_of_week INTEGER PRIMARY KEY CHECK (day_of_week BETWEEN 0 AND 6),
  is_open INTEGER NOT NULL DEFAULT 1,
  open_minute INTEGER NOT NULL DEFAULT 600,
  close_minute INTEGER NOT NULL DEFAULT 1200,
  CHECK (open_minute >= 0),
  CHECK (close_minute <= 1440),
  CHECK (close_minute > open_minute)
);

CREATE TABLE IF NOT EXISTS holidays (
  date TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  is_closed INTEGER NOT NULL DEFAULT 1,
  open_minute INTEGER,
  close_minute INTEGER,
  CHECK (is_closed IN (0, 1))
);

INSERT INTO business_hours (day_of_week, is_open, open_minute, close_minute)
VALUES
  (0, 0, 600, 1200),
  (1, 1, 600, 1200),
  (2, 1, 600, 1200),
  (3, 1, 600, 1200),
  (4, 1, 600, 1200),
  (5, 1, 600, 1200),
  (6, 1, 600, 1200)
ON CONFLICT(day_of_week) DO NOTHING;
