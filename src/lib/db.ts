import { getCloudflareContext } from "@opennextjs/cloudflare";
import type {
  AdminBarber,
  AdminExtraService,
  AdminService,
  Barber,
  BusinessHour,
  ExtraService,
  Holiday,
  NotebookEntry,
  NotebookReservationSuggestion,
  PaymentMethod,
  Reservation,
  ReservationStatus,
  Service,
} from "@/lib/types";

export type CreateReservationInput = {
  id: string;
  barberId: string;
  serviceId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  notes: string | null;
  appointmentDate: string;
  startMinute: number;
  endMinute: number;
  status: ReservationStatus;
};

export type SaveAdminSettingsInput = {
  barbers: AdminBarber[];
  services: AdminService[];
  extraServices: AdminExtraService[];
  businessHours: BusinessHour[];
  holidays: Holiday[];
};

export type CreateNotebookEntryInput = {
  id: string;
  barberId: string;
  serviceId: string;
  extraServiceId: string | null;
  servicePriceEur: number;
  extraServicePriceEur: number;
  subtotalEur: number;
  reservationId: string | null;
  appointmentDate: string;
  startMinute: number;
  customerName: string;
  customerPhone: string | null;
  tipEur: number;
  totalPaidEur: number;
  paymentMethod: PaymentMethod;
  notes: string | null;
};

const DEFAULT_OPEN = 10 * 60;
const DEFAULT_CLOSE = 20 * 60;

export async function getDb(): Promise<D1Database> {
  const { env } = await getCloudflareContext({ async: true });
  if (!env.DB) {
    throw new Error("Missing DB binding. Configure D1 as binding 'DB' in wrangler.jsonc.");
  }

  return env.DB as D1Database;
}

export async function listBarbers(): Promise<Barber[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT id, slug, name, role
       FROM barbers
       WHERE active = 1
       ORDER BY sort_order ASC, name ASC`,
    )
    .all<Barber>();

  return result.results ?? [];
}

export async function listServices(): Promise<Service[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        id,
        slug,
        name,
        duration_minutes AS durationMinutes,
        price_eur AS priceEur,
        is_vip AS isVip
       FROM services
       WHERE active = 1
       ORDER BY sort_order ASC, name ASC`,
    )
    .all<Omit<Service, "isVip"> & { isVip: number }>();

  return (result.results ?? []).map((service) => ({
    ...service,
    isVip: Number(service.isVip) === 1,
  }));
}

export async function listExtraServices(): Promise<ExtraService[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        id,
        slug,
        name,
        price_eur AS priceEur
       FROM extra_services
       WHERE active = 1
       ORDER BY sort_order ASC, name ASC`,
    )
    .all<ExtraService>();

  return result.results ?? [];
}

export async function listBarbersAdmin(): Promise<AdminBarber[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        id,
        slug,
        name,
        role,
        active,
        sort_order AS sortOrder
       FROM barbers
       WHERE active = 1
       ORDER BY sort_order ASC, name ASC`,
    )
    .all<Omit<AdminBarber, "active"> & { active: number }>();

  return (result.results ?? []).map((barber) => ({
    ...barber,
    active: Number(barber.active) === 1,
  }));
}

export async function listServicesAdmin(): Promise<AdminService[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        id,
        slug,
        name,
        duration_minutes AS durationMinutes,
        price_eur AS priceEur,
        is_vip AS isVip,
        active,
        sort_order AS sortOrder
       FROM services
       WHERE active = 1
       ORDER BY sort_order ASC, name ASC`,
    )
    .all<Omit<AdminService, "active" | "isVip"> & { active: number; isVip: number }>();

  return (result.results ?? []).map((service) => ({
    ...service,
    active: Number(service.active) === 1,
    isVip: Number(service.isVip) === 1,
  }));
}

export async function listExtraServicesAdmin(): Promise<AdminExtraService[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        id,
        slug,
        name,
        price_eur AS priceEur,
        active,
        sort_order AS sortOrder
       FROM extra_services
       WHERE active = 1
       ORDER BY sort_order ASC, name ASC`,
    )
    .all<Omit<AdminExtraService, "active"> & { active: number }>();

  return (result.results ?? []).map((service) => ({
    ...service,
    active: Number(service.active) === 1,
  }));
}

export async function listBusinessHours(): Promise<BusinessHour[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        day_of_week AS dayOfWeek,
        is_open AS isOpen,
        open_minute AS openMinute,
        close_minute AS closeMinute
       FROM business_hours
       ORDER BY day_of_week ASC`,
    )
    .all<Omit<BusinessHour, "isOpen"> & { isOpen: number }>();

  const rows = result.results ?? [];
  if (rows.length === 0) {
    return [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      dayOfWeek: day,
      isOpen: day !== 0,
      openMinute: DEFAULT_OPEN,
      closeMinute: DEFAULT_CLOSE,
    }));
  }

  return rows.map((row) => ({
    ...row,
    isOpen: Number(row.isOpen) === 1,
  }));
}

export async function listHolidays(): Promise<Holiday[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        date,
        label,
        is_closed AS isClosed,
        COALESCE(open_minute, 0) AS openMinute,
        COALESCE(close_minute, 0) AS closeMinute
       FROM holidays
       ORDER BY date ASC`,
    )
    .all<Omit<Holiday, "isClosed"> & { isClosed: number }>();

  return (result.results ?? []).map((row) => ({
    ...row,
    isClosed: Number(row.isClosed) === 1,
  }));
}

export async function saveAdminSettings(input: SaveAdminSettingsInput): Promise<void> {
  const db = await getDb();
  const statements: D1PreparedStatement[] = [];

  const barberIds = input.barbers.map((barber) => barber.id);
  const serviceIds = input.services.map((service) => service.id);
  const extraServiceIds = input.extraServices.map((service) => service.id);

  for (let index = 0; index < input.barbers.length; index += 1) {
    const barber = input.barbers[index];
    statements.push(
      db
        .prepare(
          `INSERT INTO barbers (id, slug, name, role, active, sort_order)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             slug = excluded.slug,
             name = excluded.name,
             role = excluded.role,
             active = excluded.active,
             sort_order = excluded.sort_order`,
        )
        .bind(
          barber.id,
          barber.slug,
          barber.name,
          barber.role,
          barber.active ? 1 : 0,
          Number.isFinite(barber.sortOrder) ? barber.sortOrder : index + 1,
        ),
    );
  }

  for (let index = 0; index < input.services.length; index += 1) {
    const service = input.services[index];
    statements.push(
      db
        .prepare(
          `INSERT INTO services (id, slug, name, duration_minutes, price_eur, is_vip, active, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             slug = excluded.slug,
             name = excluded.name,
             duration_minutes = excluded.duration_minutes,
             price_eur = excluded.price_eur,
             is_vip = excluded.is_vip,
             active = excluded.active,
             sort_order = excluded.sort_order`,
        )
        .bind(
          service.id,
          service.slug,
          service.name,
          service.durationMinutes,
          service.priceEur,
          service.isVip ? 1 : 0,
          service.active ? 1 : 0,
          Number.isFinite(service.sortOrder) ? service.sortOrder : index + 1,
        ),
    );
  }

  for (let index = 0; index < input.extraServices.length; index += 1) {
    const service = input.extraServices[index];
    statements.push(
      db
        .prepare(
          `INSERT INTO extra_services (id, slug, name, price_eur, active, sort_order)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             slug = excluded.slug,
             name = excluded.name,
             price_eur = excluded.price_eur,
             active = excluded.active,
             sort_order = excluded.sort_order`,
        )
        .bind(
          service.id,
          service.slug,
          service.name,
          service.priceEur,
          service.active ? 1 : 0,
          Number.isFinite(service.sortOrder) ? service.sortOrder : index + 1,
        ),
    );
  }

  if (barberIds.length > 0) {
    const placeholders = barberIds.map(() => "?").join(", ");
    statements.push(
      db
        .prepare(`UPDATE barbers SET active = 0 WHERE id NOT IN (${placeholders})`)
        .bind(...barberIds),
    );
  }

  if (serviceIds.length > 0) {
    const placeholders = serviceIds.map(() => "?").join(", ");
    statements.push(
      db
        .prepare(`UPDATE services SET active = 0 WHERE id NOT IN (${placeholders})`)
        .bind(...serviceIds),
    );
  }

  if (extraServiceIds.length > 0) {
    const placeholders = extraServiceIds.map(() => "?").join(", ");
    statements.push(
      db
        .prepare(`UPDATE extra_services SET active = 0 WHERE id NOT IN (${placeholders})`)
        .bind(...extraServiceIds),
    );
  } else {
    statements.push(db.prepare("UPDATE extra_services SET active = 0"));
  }

  for (const day of input.businessHours) {
    statements.push(
      db
        .prepare(
          `INSERT INTO business_hours (day_of_week, is_open, open_minute, close_minute)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(day_of_week) DO UPDATE SET
             is_open = excluded.is_open,
             open_minute = excluded.open_minute,
             close_minute = excluded.close_minute`,
        )
        .bind(
          day.dayOfWeek,
          day.isOpen ? 1 : 0,
          day.openMinute,
          day.closeMinute,
        ),
    );
  }

  statements.push(db.prepare("DELETE FROM holidays"));
  for (const holiday of input.holidays) {
    statements.push(
      db
        .prepare(
          `INSERT INTO holidays (date, label, is_closed, open_minute, close_minute)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(date) DO UPDATE SET
             label = excluded.label,
             is_closed = excluded.is_closed,
             open_minute = excluded.open_minute,
             close_minute = excluded.close_minute`,
        )
        .bind(
          holiday.date,
          holiday.label,
          holiday.isClosed ? 1 : 0,
          holiday.isClosed ? null : holiday.openMinute,
          holiday.isClosed ? null : holiday.closeMinute,
        ),
    );
  }

  await db.batch(statements);
}

export async function getServiceById(serviceId: string): Promise<Service | null> {
  const db = await getDb();
  const service = await db
    .prepare(
      `SELECT
        id,
        slug,
        name,
        duration_minutes AS durationMinutes,
        price_eur AS priceEur,
        is_vip AS isVip
       FROM services
       WHERE id = ? AND active = 1`,
    )
    .bind(serviceId)
    .first<Omit<Service, "isVip"> & { isVip: number }>();

  if (!service) {
    return null;
  }

  return {
    ...service,
    isVip: Number(service.isVip) === 1,
  };
}

export async function getServiceByIdAny(serviceId: string): Promise<Service | null> {
  const db = await getDb();
  const service = await db
    .prepare(
      `SELECT
        id,
        slug,
        name,
        duration_minutes AS durationMinutes,
        price_eur AS priceEur,
        is_vip AS isVip
       FROM services
       WHERE id = ?`,
    )
    .bind(serviceId)
    .first<Omit<Service, "isVip"> & { isVip: number }>();

  if (!service) {
    return null;
  }

  return {
    ...service,
    isVip: Number(service.isVip) === 1,
  };
}

export async function getExtraServiceById(extraServiceId: string): Promise<ExtraService | null> {
  const db = await getDb();
  const service = await db
    .prepare(
      `SELECT
        id,
        slug,
        name,
        price_eur AS priceEur
       FROM extra_services
       WHERE id = ? AND active = 1`,
    )
    .bind(extraServiceId)
    .first<ExtraService>();

  return service ?? null;
}

export async function getBarberById(barberId: string): Promise<Barber | null> {
  const db = await getDb();
  const barber = await db
    .prepare(
      `SELECT id, slug, name, role
       FROM barbers
       WHERE id = ? AND active = 1`,
    )
    .bind(barberId)
    .first<Barber>();

  return barber ?? null;
}

export async function getWorkingWindowForDateFromDb(
  date: string,
): Promise<{ startMinute: number; endMinute: number } | null> {
  const db = await getDb();

  const holiday = await db
    .prepare(
      `SELECT
        is_closed AS isClosed,
        COALESCE(open_minute, 0) AS openMinute,
        COALESCE(close_minute, 0) AS closeMinute
       FROM holidays
       WHERE date = ?`,
    )
    .bind(date)
    .first<{ isClosed: number; openMinute: number; closeMinute: number }>();

  if (holiday) {
    if (Number(holiday.isClosed) === 1) {
      return null;
    }

    return {
      startMinute: holiday.openMinute,
      endMinute: holiday.closeMinute,
    };
  }

  const dayOfWeek = new Date(`${date}T12:00:00Z`).getUTCDay();
  const row = await db
    .prepare(
      `SELECT
        is_open AS isOpen,
        open_minute AS openMinute,
        close_minute AS closeMinute
       FROM business_hours
       WHERE day_of_week = ?`,
    )
    .bind(dayOfWeek)
    .first<{ isOpen: number; openMinute: number; closeMinute: number }>();

  if (!row) {
    if (dayOfWeek === 0) {
      return null;
    }
    return {
      startMinute: DEFAULT_OPEN,
      endMinute: DEFAULT_CLOSE,
    };
  }

  if (Number(row.isOpen) === 0) {
    return null;
  }

  return {
    startMinute: row.openMinute,
    endMinute: row.closeMinute,
  };
}

export async function listBlockedRanges(params: {
  barberId: string;
  appointmentDate: string;
}): Promise<Array<{ startMinute: number; endMinute: number }>> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT start_minute AS startMinute, end_minute AS endMinute
       FROM reservations
       WHERE barber_id = ?
         AND appointment_date = ?
         AND status IN ('pending', 'confirmed')`,
    )
    .bind(params.barberId, params.appointmentDate)
    .all<{ startMinute: number; endMinute: number }>();

  return result.results ?? [];
}

export async function createReservation(input: CreateReservationInput): Promise<boolean> {
  const db = await getDb();

  const result = await db
    .prepare(
      `INSERT INTO reservations (
        id,
        barber_id,
        service_id,
        customer_name,
        customer_phone,
        customer_email,
        notes,
        appointment_date,
        start_minute,
        end_minute,
        status
      )
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1
        FROM reservations
        WHERE barber_id = ?
          AND appointment_date = ?
          AND status IN ('pending', 'confirmed')
          AND start_minute < ?
          AND end_minute > ?
      )`,
    )
    .bind(
      input.id,
      input.barberId,
      input.serviceId,
      input.customerName,
      input.customerPhone,
      input.customerEmail,
      input.notes,
      input.appointmentDate,
      input.startMinute,
      input.endMinute,
      input.status,
      input.barberId,
      input.appointmentDate,
      input.endMinute,
      input.startMinute,
    )
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function listReservationsByDate(appointmentDate: string): Promise<Reservation[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        r.id,
        r.appointment_date AS appointmentDate,
        r.start_minute AS startMinute,
        r.end_minute AS endMinute,
        r.status,
        r.customer_name AS customerName,
        r.customer_phone AS customerPhone,
        r.customer_email AS customerEmail,
        r.notes,
        b.id AS barberId,
        b.name AS barberName,
        s.id AS serviceId,
        s.name AS serviceName,
        r.created_at AS createdAt
      FROM reservations r
      INNER JOIN barbers b ON b.id = r.barber_id
      INNER JOIN services s ON s.id = r.service_id
      WHERE r.appointment_date = ?
      ORDER BY r.start_minute ASC, b.sort_order ASC`,
    )
    .bind(appointmentDate)
    .all<Reservation>();

  return result.results ?? [];
}

export async function getReservationById(reservationId: string): Promise<Reservation | null> {
  const db = await getDb();
  const reservation = await db
    .prepare(
      `SELECT
        r.id,
        r.appointment_date AS appointmentDate,
        r.start_minute AS startMinute,
        r.end_minute AS endMinute,
        r.status,
        r.customer_name AS customerName,
        r.customer_phone AS customerPhone,
        r.customer_email AS customerEmail,
        r.notes,
        b.id AS barberId,
        b.name AS barberName,
        s.id AS serviceId,
        s.name AS serviceName,
        r.created_at AS createdAt
      FROM reservations r
      INNER JOIN barbers b ON b.id = r.barber_id
      INNER JOIN services s ON s.id = r.service_id
      WHERE r.id = ?`,
    )
    .bind(reservationId)
    .first<Reservation>();

  return reservation ?? null;
}

export async function listReservationsByDateRange(params: {
  startDate: string;
  endDate: string;
}): Promise<Reservation[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        r.id,
        r.appointment_date AS appointmentDate,
        r.start_minute AS startMinute,
        r.end_minute AS endMinute,
        r.status,
        r.customer_name AS customerName,
        r.customer_phone AS customerPhone,
        r.customer_email AS customerEmail,
        r.notes,
        b.id AS barberId,
        b.name AS barberName,
        s.id AS serviceId,
        s.name AS serviceName,
        r.created_at AS createdAt
      FROM reservations r
      INNER JOIN barbers b ON b.id = r.barber_id
      INNER JOIN services s ON s.id = r.service_id
      WHERE r.appointment_date >= ?
        AND r.appointment_date <= ?
        AND r.status IN ('pending', 'confirmed')
      ORDER BY r.appointment_date ASC, r.start_minute ASC, b.sort_order ASC`,
    )
    .bind(params.startDate, params.endDate)
    .all<Reservation>();

  return result.results ?? [];
}

export async function listReservationCountsByDateRange(params: {
  startDate: string;
  endDate: string;
}): Promise<Array<{ date: string; total: number }>> {
  const db = await getDb();
  const result = await db
    .prepare(
      `SELECT
        appointment_date AS date,
        COUNT(*) AS total
      FROM reservations
      WHERE appointment_date >= ?
        AND appointment_date <= ?
        AND status IN ('pending', 'confirmed')
      GROUP BY appointment_date
      ORDER BY appointment_date ASC`,
    )
    .bind(params.startDate, params.endDate)
    .all<{ date: string; total: number }>();

  return result.results ?? [];
}

export async function getBarberPinHash(barberId: string): Promise<string | null> {
  const db = await getDb();
  const row = await db
    .prepare("SELECT pin_hash AS pinHash FROM barber_security_codes WHERE barber_id = ?")
    .bind(barberId)
    .first<{ pinHash: string }>();

  return row?.pinHash ?? null;
}

export async function upsertBarberPinHash(barberId: string, pinHash: string): Promise<void> {
  const db = await getDb();
  await db
    .prepare(
      `INSERT INTO barber_security_codes (barber_id, pin_hash)
       VALUES (?, ?)
       ON CONFLICT(barber_id) DO UPDATE SET
         pin_hash = excluded.pin_hash`,
    )
    .bind(barberId, pinHash)
    .run();
}

export async function listNotebookSuggestions(params: {
  barberId: string;
  date: string;
  limit?: number;
}): Promise<NotebookReservationSuggestion[]> {
  const db = await getDb();
  const limit = params.limit ?? 3;

  const result = await db
    .prepare(
      `SELECT
        r.id AS reservationId,
        r.appointment_date AS appointmentDate,
        r.start_minute AS startMinute,
        r.customer_name AS customerName,
        r.customer_phone AS customerPhone,
        s.id AS serviceId,
        s.name AS serviceName
      FROM reservations r
      INNER JOIN services s ON s.id = r.service_id
      WHERE r.barber_id = ?
        AND r.appointment_date = ?
        AND r.status IN ('pending', 'confirmed')
        AND NOT EXISTS (
          SELECT 1
          FROM notebook_entries ne
          WHERE ne.reservation_id = r.id
        )
      ORDER BY r.start_minute ASC
      LIMIT ?`,
    )
    .bind(params.barberId, params.date, limit)
    .all<NotebookReservationSuggestion>();

  return result.results ?? [];
}

export async function createNotebookEntry(input: CreateNotebookEntryInput): Promise<boolean> {
  const db = await getDb();
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO notebook_entries (
        id,
        barber_id,
        service_id,
        extra_service_id,
        service_price_eur,
        extra_service_price_eur,
        subtotal_eur,
        reservation_id,
        appointment_date,
        start_minute,
        customer_name,
        customer_phone,
        tip_eur,
        total_paid_eur,
        payment_method,
        notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      input.id,
      input.barberId,
      input.serviceId,
      input.extraServiceId,
      input.servicePriceEur,
      input.extraServicePriceEur,
      input.subtotalEur,
      input.reservationId,
      input.appointmentDate,
      input.startMinute,
      input.customerName,
      input.customerPhone,
      input.tipEur,
      input.totalPaidEur,
      input.paymentMethod,
      input.notes,
    )
    .run();

  return (result.meta.changes ?? 0) > 0;
}

const NOTEBOOK_ENTRY_SELECT = `SELECT
  ne.id,
  ne.barber_id AS barberId,
  b.name AS barberName,
  ne.service_id AS serviceId,
  s.name AS serviceName,
  ne.service_price_eur AS servicePriceEur,
  ne.extra_service_id AS extraServiceId,
  es.name AS extraServiceName,
  ne.extra_service_price_eur AS extraServicePriceEur,
  ne.subtotal_eur AS subtotalEur,
  ne.reservation_id AS reservationId,
  ne.appointment_date AS appointmentDate,
  ne.start_minute AS startMinute,
  ne.customer_name AS customerName,
  ne.customer_phone AS customerPhone,
  ne.tip_eur AS tipEur,
  ne.total_paid_eur AS totalPaidEur,
  ne.payment_method AS paymentMethod,
  ne.notes,
  ne.created_at AS createdAt
FROM notebook_entries ne
INNER JOIN barbers b ON b.id = ne.barber_id
INNER JOIN services s ON s.id = ne.service_id
LEFT JOIN extra_services es ON es.id = ne.extra_service_id`;

export async function getNotebookEntryById(params: { id: string; barberId: string }): Promise<NotebookEntry | null> {
  const db = await getDb();
  const row = await db
    .prepare(
      `${NOTEBOOK_ENTRY_SELECT}
       WHERE ne.id = ? AND ne.barber_id = ?
       LIMIT 1`,
    )
    .bind(params.id, params.barberId)
    .first<NotebookEntry>();

  return row ?? null;
}

export async function getNotebookEntryByIdAdmin(id: string): Promise<NotebookEntry | null> {
  const db = await getDb();
  const row = await db
    .prepare(
      `${NOTEBOOK_ENTRY_SELECT}
       WHERE ne.id = ?
       LIMIT 1`,
    )
    .bind(id)
    .first<NotebookEntry>();

  return row ?? null;
}

export async function updateNotebookEntry(params: {
  id: string;
  barberId: string;
  appointmentDate: string;
  serviceId: string;
  extraServiceId: string | null;
  servicePriceEur: number;
  extraServicePriceEur: number;
  subtotalEur: number;
  startMinute: number;
  customerName: string;
  customerPhone: string | null;
  tipEur: number;
  totalPaidEur: number;
  paymentMethod: PaymentMethod;
  notes: string | null;
}): Promise<boolean> {
  const db = await getDb();
  const result = await db
    .prepare(
      `UPDATE notebook_entries
       SET
         service_id = ?,
         extra_service_id = ?,
         service_price_eur = ?,
         extra_service_price_eur = ?,
         subtotal_eur = ?,
         start_minute = ?,
         customer_name = ?,
         customer_phone = ?,
         tip_eur = ?,
         total_paid_eur = ?,
         payment_method = ?,
         notes = ?
       WHERE id = ?
         AND barber_id = ?
         AND appointment_date = ?`,
    )
    .bind(
      params.serviceId,
      params.extraServiceId,
      params.servicePriceEur,
      params.extraServicePriceEur,
      params.subtotalEur,
      params.startMinute,
      params.customerName,
      params.customerPhone,
      params.tipEur,
      params.totalPaidEur,
      params.paymentMethod,
      params.notes,
      params.id,
      params.barberId,
      params.appointmentDate,
    )
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function updateNotebookEntryAdmin(params: {
  id: string;
  barberId: string;
  appointmentDate: string;
  serviceId: string;
  extraServiceId: string | null;
  servicePriceEur: number;
  extraServicePriceEur: number;
  subtotalEur: number;
  startMinute: number;
  customerName: string;
  customerPhone: string | null;
  tipEur: number;
  totalPaidEur: number;
  paymentMethod: PaymentMethod;
  notes: string | null;
}): Promise<boolean> {
  const db = await getDb();
  const result = await db
    .prepare(
      `UPDATE notebook_entries
       SET
         barber_id = ?,
         appointment_date = ?,
         service_id = ?,
         extra_service_id = ?,
         service_price_eur = ?,
         extra_service_price_eur = ?,
         subtotal_eur = ?,
         start_minute = ?,
         customer_name = ?,
         customer_phone = ?,
         tip_eur = ?,
         total_paid_eur = ?,
         payment_method = ?,
         notes = ?
       WHERE id = ?`,
    )
    .bind(
      params.barberId,
      params.appointmentDate,
      params.serviceId,
      params.extraServiceId,
      params.servicePriceEur,
      params.extraServicePriceEur,
      params.subtotalEur,
      params.startMinute,
      params.customerName,
      params.customerPhone,
      params.tipEur,
      params.totalPaidEur,
      params.paymentMethod,
      params.notes,
      params.id,
    )
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function deleteNotebookEntry(params: {
  id: string;
  barberId: string;
  appointmentDate: string;
}): Promise<boolean> {
  const db = await getDb();
  const result = await db
    .prepare(
      `DELETE FROM notebook_entries
       WHERE id = ?
         AND barber_id = ?
         AND appointment_date = ?`,
    )
    .bind(params.id, params.barberId, params.appointmentDate)
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function deleteNotebookEntryAdmin(id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db
    .prepare(
      `DELETE FROM notebook_entries
       WHERE id = ?`,
    )
    .bind(id)
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function listNotebookEntries(params: {
  startDate: string;
  endDate: string;
  barberId?: string;
}): Promise<NotebookEntry[]> {
  const db = await getDb();
  const whereBarber = params.barberId ? "AND ne.barber_id = ?" : "";

  const statement = db.prepare(
    `${NOTEBOOK_ENTRY_SELECT}
     WHERE ne.appointment_date >= ?
       AND ne.appointment_date <= ?
       ${whereBarber}
     ORDER BY ne.appointment_date DESC, ne.start_minute ASC, b.sort_order ASC`,
  );

  const result = params.barberId
    ? await statement.bind(params.startDate, params.endDate, params.barberId).all<NotebookEntry>()
    : await statement.bind(params.startDate, params.endDate).all<NotebookEntry>();

  return result.results ?? [];
}

export async function listAllNotebookEntries(): Promise<NotebookEntry[]> {
  const db = await getDb();
  const result = await db
    .prepare(
      `${NOTEBOOK_ENTRY_SELECT}
       ORDER BY ne.appointment_date DESC, ne.start_minute ASC, b.sort_order ASC`,
    )
    .all<NotebookEntry>();

  return result.results ?? [];
}

export async function updateReservationStatus(params: {
  id: string;
  status: ReservationStatus;
}): Promise<boolean> {
  const db = await getDb();
  const result = await db
    .prepare("UPDATE reservations SET status = ? WHERE id = ?")
    .bind(params.status, params.id)
    .run();

  return (result.meta.changes ?? 0) > 0;
}
