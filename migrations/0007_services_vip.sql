PRAGMA foreign_keys = ON;

ALTER TABLE services
ADD COLUMN is_vip INTEGER NOT NULL DEFAULT 0 CHECK (is_vip IN (0, 1));
