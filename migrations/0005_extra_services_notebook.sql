PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS extra_services (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_eur REAL NOT NULL DEFAULT 0 CHECK (price_eur >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO extra_services (id, slug, name, price_eur, active, sort_order)
VALUES ('extra-cera', 'cera', 'Cera', 2, 1, 1);

ALTER TABLE notebook_entries
ADD COLUMN extra_service_id TEXT REFERENCES extra_services(id);

CREATE INDEX IF NOT EXISTS idx_extra_services_sort
  ON extra_services (sort_order, name);

CREATE INDEX IF NOT EXISTS idx_notebook_entries_extra_service
  ON notebook_entries (extra_service_id);
