import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import {
  listBarbersAdmin,
  listBusinessHours,
  listExtraServicesAdmin,
  listHolidays,
  listServicesAdmin,
  saveAdminSettings,
} from "@/lib/db";
import type { AdminBarber, AdminExtraService, AdminService, BusinessHour, Holiday } from "@/lib/types";

type SettingsPayload = {
  barbers?: AdminBarber[];
  services?: AdminService[];
  extraServices?: AdminExtraService[];
  businessHours?: BusinessHour[];
  holidays?: Holiday[];
};

function safeString(value: unknown, max = 120): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return parsed;
}

function sanitizeBarbers(input: unknown): AdminBarber[] {
  if (!Array.isArray(input)) {
    return [];
  }

  const rows = input
    .map((item, index) => {
      const row = item as Partial<AdminBarber>;
      const id = safeString(row.id, 80);
      const name = safeString(row.name, 80);
      if (!id || !name) {
        return null;
      }

      return {
        id,
        slug: safeString(row.slug, 80),
        name,
        role: safeString(row.role, 80),
        active: Boolean(row.active),
        sortOrder: toNumber(row.sortOrder, index + 1),
      } satisfies AdminBarber;
    })
    .filter((row): row is AdminBarber => row !== null);

  return rows.map((row, index) => ({
    ...row,
    sortOrder: index + 1,
  }));
}

function sanitizeServices(input: unknown): AdminService[] {
  if (!Array.isArray(input)) {
    return [];
  }

  const rows = input
    .map((item, index) => {
      const row = item as Partial<AdminService>;
      const id = safeString(row.id, 80);
      const name = safeString(row.name, 100);
      if (!id || !name) {
        return null;
      }

      const durationMinutes = Math.max(5, Math.min(240, toNumber(row.durationMinutes, 30)));
      const priceEur = Math.max(0, Math.min(999, toNumber(row.priceEur, 0)));

      return {
        id,
        slug: safeString(row.slug, 80),
        name,
        durationMinutes,
        priceEur,
        isVip: Boolean(row.isVip),
        active: Boolean(row.active),
        sortOrder: toNumber(row.sortOrder, index + 1),
      } satisfies AdminService;
    })
    .filter((row): row is AdminService => row !== null);

  return rows.map((row, index) => ({
    ...row,
    sortOrder: index + 1,
  }));
}

function sanitizeBusinessHours(input: unknown): BusinessHour[] {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .map((item) => {
      const row = item as Partial<BusinessHour>;
      const dayOfWeek = toNumber(row.dayOfWeek, -1);
      if (dayOfWeek < 0 || dayOfWeek > 6) {
        return null;
      }

      const openMinute = Math.max(0, Math.min(1439, toNumber(row.openMinute, 600)));
      const closeMinute = Math.max(openMinute + 1, Math.min(1440, toNumber(row.closeMinute, 1200)));

      return {
        dayOfWeek,
        isOpen: Boolean(row.isOpen),
        openMinute,
        closeMinute,
      } satisfies BusinessHour;
    })
    .filter((row): row is BusinessHour => row !== null);
}

function sanitizeExtraServices(input: unknown): AdminExtraService[] {
  if (!Array.isArray(input)) {
    return [];
  }

  const rows = input
    .map((item, index) => {
      const row = item as Partial<AdminExtraService>;
      const id = safeString(row.id, 80);
      const name = safeString(row.name, 100);
      if (!id || !name) {
        return null;
      }

      return {
        id,
        slug: safeString(row.slug, 80),
        name,
        priceEur: Math.max(0, Math.min(999, toNumber(row.priceEur, 0))),
        active: Boolean(row.active),
        sortOrder: toNumber(row.sortOrder, index + 1),
      } satisfies AdminExtraService;
    })
    .filter((row): row is AdminExtraService => row !== null);

  return rows.map((row, index) => ({
    ...row,
    sortOrder: index + 1,
  }));
}

function sanitizeHolidays(input: unknown): Holiday[] {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .map((item) => {
      const row = item as Partial<Holiday>;
      const date = safeString(row.date, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return null;
      }

      const isClosed = Boolean(row.isClosed);
      const openMinute = Math.max(0, Math.min(1439, toNumber(row.openMinute, 600)));
      const closeMinute = Math.max(openMinute + 1, Math.min(1440, toNumber(row.closeMinute, 1200)));

      return {
        date,
        label: safeString(row.label, 120),
        isClosed,
        openMinute,
        closeMinute,
      } satisfies Holiday;
    })
    .filter((row): row is Holiday => row !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const [barbers, services, extraServices, businessHours, holidays] = await Promise.all([
    listBarbersAdmin(),
    listServicesAdmin(),
    listExtraServicesAdmin(),
    listBusinessHours(),
    listHolidays(),
  ]);

  return NextResponse.json({
    barbers,
    services,
    extraServices,
    businessHours,
    holidays,
  });
}

export async function PUT(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const payload = (await request.json()) as SettingsPayload;

  const barbers = sanitizeBarbers(payload.barbers);
  const services = sanitizeServices(payload.services);
  const extraServices = sanitizeExtraServices(payload.extraServices);
  const businessHours = sanitizeBusinessHours(payload.businessHours);
  const holidays = sanitizeHolidays(payload.holidays);

  if (barbers.length === 0 || services.length === 0 || businessHours.length === 0) {
    return NextResponse.json(
      { error: "Datos inválidos: barberos, servicios y horarios no pueden quedar vacíos." },
      { status: 400 },
    );
  }

  await saveAdminSettings({
    barbers,
    services,
    extraServices,
    businessHours,
    holidays,
  });

  return NextResponse.json({ ok: true });
}
