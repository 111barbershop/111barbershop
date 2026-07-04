PRAGMA foreign_keys = ON;

ALTER TABLE notebook_entries
ADD COLUMN service_price_eur REAL NOT NULL DEFAULT 0 CHECK (service_price_eur >= 0);

ALTER TABLE notebook_entries
ADD COLUMN extra_service_price_eur REAL NOT NULL DEFAULT 0 CHECK (extra_service_price_eur >= 0);

ALTER TABLE notebook_entries
ADD COLUMN subtotal_eur REAL NOT NULL DEFAULT 0 CHECK (subtotal_eur >= 0);

ALTER TABLE notebook_entries
ADD COLUMN total_paid_eur REAL NOT NULL DEFAULT 0 CHECK (total_paid_eur >= 0);

UPDATE notebook_entries
SET
  service_price_eur = COALESCE((SELECT s.price_eur FROM services s WHERE s.id = notebook_entries.service_id), 0),
  extra_service_price_eur = COALESCE(
    (SELECT es.price_eur FROM extra_services es WHERE es.id = notebook_entries.extra_service_id),
    0
  ),
  subtotal_eur = COALESCE((SELECT s.price_eur FROM services s WHERE s.id = notebook_entries.service_id), 0)
    + COALESCE((SELECT es.price_eur FROM extra_services es WHERE es.id = notebook_entries.extra_service_id), 0),
  total_paid_eur = COALESCE((SELECT s.price_eur FROM services s WHERE s.id = notebook_entries.service_id), 0)
    + COALESCE((SELECT es.price_eur FROM extra_services es WHERE es.id = notebook_entries.extra_service_id), 0)
    + COALESCE(notebook_entries.tip_eur, 0);
