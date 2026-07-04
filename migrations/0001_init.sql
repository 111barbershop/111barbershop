PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS barbers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  price_eur REAL NOT NULL CHECK (price_eur >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  barber_id TEXT NOT NULL,
  service_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  notes TEXT,
  appointment_date TEXT NOT NULL,
  start_minute INTEGER NOT NULL,
  end_minute INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  FOREIGN KEY (barber_id) REFERENCES barbers(id),
  FOREIGN KEY (service_id) REFERENCES services(id),
  CHECK (start_minute >= 0),
  CHECK (end_minute <= 1440),
  CHECK (end_minute > start_minute)
);

CREATE INDEX IF NOT EXISTS idx_reservations_barber_date
  ON reservations (barber_id, appointment_date);

CREATE INDEX IF NOT EXISTS idx_reservations_date
  ON reservations (appointment_date);

CREATE TRIGGER IF NOT EXISTS trg_reservations_updated_at
AFTER UPDATE ON reservations
FOR EACH ROW
BEGIN
  UPDATE reservations
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
  WHERE id = NEW.id;
END;

INSERT OR IGNORE INTO barbers (id, slug, name, role, sort_order) VALUES
  ('barber-anas', 'anas', 'Anas', 'Senior Barber', 1),
  ('barber-younes', 'younes', 'Younes', 'Fade Specialist', 2);

INSERT OR IGNORE INTO services (id, slug, name, duration_minutes, price_eur, sort_order) VALUES
  ('svc-degradado', 'corte-degradado', 'Corte Degradado', 30, 14, 1),
  ('svc-corte-peinado', 'corte-peinado', 'Corte + Peinado', 40, 16, 2),
  ('svc-corte-barba', 'corte-barba', 'Corte + Arreglo Barba', 45, 20, 3),
  ('svc-arreglo-barba', 'arreglo-barba', 'Arreglo Barba', 25, 10, 4);
