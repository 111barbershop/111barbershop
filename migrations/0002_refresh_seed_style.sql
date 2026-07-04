PRAGMA foreign_keys = ON;

UPDATE barbers SET active = 0 WHERE id NOT IN ('barber-anas', 'barber-younes');

INSERT INTO barbers (id, slug, name, role, active, sort_order) VALUES
  ('barber-anas', 'anas', 'Anas', 'Senior Barber', 1, 1),
  ('barber-younes', 'younes', 'Younes', 'Fade Specialist', 1, 2)
ON CONFLICT(id) DO UPDATE SET
  slug = excluded.slug,
  name = excluded.name,
  role = excluded.role,
  active = excluded.active,
  sort_order = excluded.sort_order;

UPDATE services SET active = 0 WHERE id NOT IN ('svc-degradado', 'svc-corte-peinado', 'svc-corte-barba', 'svc-arreglo-barba');

INSERT INTO services (id, slug, name, duration_minutes, price_eur, active, sort_order) VALUES
  ('svc-degradado', 'corte-degradado', 'Corte Degradado', 30, 14, 1, 1),
  ('svc-corte-peinado', 'corte-peinado', 'Corte + Peinado', 40, 16, 1, 2),
  ('svc-corte-barba', 'corte-barba', 'Corte + Arreglo Barba', 45, 20, 1, 3),
  ('svc-arreglo-barba', 'arreglo-barba', 'Arreglo Barba', 25, 10, 1, 4)
ON CONFLICT(id) DO UPDATE SET
  slug = excluded.slug,
  name = excluded.name,
  duration_minutes = excluded.duration_minutes,
  price_eur = excluded.price_eur,
  active = excluded.active,
  sort_order = excluded.sort_order;
