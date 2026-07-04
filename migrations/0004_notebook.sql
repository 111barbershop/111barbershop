PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS barber_security_codes (
  barber_id TEXT PRIMARY KEY,
  pin_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (barber_id) REFERENCES barbers(id)
);

CREATE TRIGGER IF NOT EXISTS trg_barber_security_codes_updated_at
AFTER UPDATE ON barber_security_codes
FOR EACH ROW
BEGIN
  UPDATE barber_security_codes
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
  WHERE barber_id = NEW.barber_id;
END;

CREATE TABLE IF NOT EXISTS notebook_entries (
  id TEXT PRIMARY KEY,
  barber_id TEXT NOT NULL,
  service_id TEXT NOT NULL,
  reservation_id TEXT,
  appointment_date TEXT NOT NULL,
  start_minute INTEGER NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  tip_eur REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'card')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (barber_id) REFERENCES barbers(id),
  FOREIGN KEY (service_id) REFERENCES services(id),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  CHECK (start_minute >= 0),
  CHECK (start_minute < 1440),
  CHECK (tip_eur >= 0)
);

CREATE INDEX IF NOT EXISTS idx_notebook_entries_barber_date
  ON notebook_entries (barber_id, appointment_date, start_minute);

CREATE INDEX IF NOT EXISTS idx_notebook_entries_date
  ON notebook_entries (appointment_date, start_minute);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notebook_entries_unique_reservation
  ON notebook_entries (reservation_id)
  WHERE reservation_id IS NOT NULL;

CREATE TRIGGER IF NOT EXISTS trg_notebook_entries_updated_at
AFTER UPDATE ON notebook_entries
FOR EACH ROW
BEGIN
  UPDATE notebook_entries
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
  WHERE id = NEW.id;
END;
