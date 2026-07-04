import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import { listBarbersAdmin, listNotebookEntries } from "@/lib/db";
import { getTodayInMadrid, isValidDateInput } from "@/lib/time";
import type { NotebookEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

type Scope = "day" | "week" | "month";

type Summary = {
  total: number;
  tips: number;
  cash: number;
  card: number;
  cashAmount: number;
  cardAmount: number;
  totalAmount: number;
  totalWithTips: number;
};

type BarberSummary = Summary & {
  barberId: string;
  barberName: string;
};

type RevenueSlice = {
  barberId: string;
  barberName: string;
  amount: number;
};

type RevenueByDateRow = {
  date: string;
  totalAmount: number;
  byBarber: RevenueSlice[];
};

type RevenueByHourRow = {
  hour: number;
  totalAmount: number;
  byBarber: RevenueSlice[];
};

type UsageRow = {
  key: string;
  label: string;
  total: number;
  revenue: number;
};

function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekRange(date: string): { startDate: string; endDate: string } {
  const [year, month, day] = date.split("-").map(Number);
  const current = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const dayOfWeek = current.getUTCDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = new Date(current);
  start.setUTCDate(current.getUTCDate() + diffToMonday);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

function monthRange(date: string): { startDate: string; endDate: string } {
  const [year, month] = date.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0));
  const end = new Date(Date.UTC(year, month, 0, 12, 0, 0));

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function summarize(entries: NotebookEntry[]): Summary {
  let tips = 0;
  let cash = 0;
  let card = 0;
  let cashAmount = 0;
  let cardAmount = 0;
  let totalWithTips = 0;

  for (const entry of entries) {
    const amount = entry.subtotalEur;
    tips += entry.tipEur;
    if (entry.paymentMethod === "cash") {
      cash += 1;
      cashAmount += amount;
    } else {
      card += 1;
      cardAmount += amount;
    }
    totalWithTips += entry.totalPaidEur;
  }

  const totalAmount = cashAmount + cardAmount;
  return {
    total: entries.length,
    tips: roundCurrency(tips),
    cash,
    card,
    cashAmount: roundCurrency(cashAmount),
    cardAmount: roundCurrency(cardAmount),
    totalAmount: roundCurrency(totalAmount),
    totalWithTips: roundCurrency(totalWithTips),
  };
}

function summarizeByBarber(entries: NotebookEntry[]): BarberSummary[] {
  const map = new Map<string, BarberSummary>();

  for (const entry of entries) {
    const existing = map.get(entry.barberId) ?? {
      barberId: entry.barberId,
      barberName: entry.barberName,
      total: 0,
      tips: 0,
      cash: 0,
      card: 0,
      cashAmount: 0,
      cardAmount: 0,
      totalAmount: 0,
      totalWithTips: 0,
    };

    const amount = entry.subtotalEur;
    existing.total += 1;
    existing.tips += entry.tipEur;
    if (entry.paymentMethod === "cash") {
      existing.cash += 1;
      existing.cashAmount += amount;
    } else {
      existing.card += 1;
      existing.cardAmount += amount;
    }
    existing.totalAmount += amount;
    existing.totalWithTips += entry.totalPaidEur;

    map.set(entry.barberId, existing);
  }

  return Array.from(map.values())
    .map((row) => ({
      ...row,
      tips: roundCurrency(row.tips),
      cashAmount: roundCurrency(row.cashAmount),
      cardAmount: roundCurrency(row.cardAmount),
      totalAmount: roundCurrency(row.totalAmount),
      totalWithTips: roundCurrency(row.totalWithTips),
    }))
    .sort((a, b) => a.barberName.localeCompare(b.barberName, "es"));
}

function buildHourlyData(entries: NotebookEntry[]): Array<{ hour: number; total: number }> {
  const map = new Map<number, number>();
  for (const entry of entries) {
    const hour = Math.floor(entry.startMinute / 60);
    map.set(hour, (map.get(hour) ?? 0) + 1);
  }

  return Array.from(map.entries())
    .map(([hour, total]) => ({ hour, total }))
    .sort((a, b) => a.hour - b.hour);
}

function buildTimeline(entries: NotebookEntry[]): Array<{ date: string; total: number }> {
  const map = new Map<string, number>();
  for (const entry of entries) {
    map.set(entry.appointmentDate, (map.get(entry.appointmentDate) ?? 0) + 1);
  }

  return Array.from(map.entries())
    .map(([timelineDate, total]) => ({ date: timelineDate, total }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function buildRevenueByDate(entries: NotebookEntry[]): RevenueByDateRow[] {
  const map = new Map<
    string,
    {
      totalAmount: number;
      byBarber: Map<string, RevenueSlice>;
    }
  >();

  for (const entry of entries) {
    const bucket = map.get(entry.appointmentDate) ?? {
      totalAmount: 0,
      byBarber: new Map<string, RevenueSlice>(),
    };
    bucket.totalAmount += entry.subtotalEur;

    const barberRow = bucket.byBarber.get(entry.barberId) ?? {
      barberId: entry.barberId,
      barberName: entry.barberName,
      amount: 0,
    };
    barberRow.amount += entry.subtotalEur;
    bucket.byBarber.set(entry.barberId, barberRow);
    map.set(entry.appointmentDate, bucket);
  }

  return Array.from(map.entries())
    .map(([date, bucket]) => ({
      date,
      totalAmount: roundCurrency(bucket.totalAmount),
      byBarber: Array.from(bucket.byBarber.values())
        .map((slice) => ({
          ...slice,
          amount: roundCurrency(slice.amount),
        }))
        .sort((a, b) => b.amount - a.amount || a.barberName.localeCompare(b.barberName, "es")),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function buildRevenueByHour(entries: NotebookEntry[]): RevenueByHourRow[] {
  const map = new Map<
    number,
    {
      totalAmount: number;
      byBarber: Map<string, RevenueSlice>;
    }
  >();

  for (const entry of entries) {
    const hour = Math.floor(entry.startMinute / 60);
    const bucket = map.get(hour) ?? {
      totalAmount: 0,
      byBarber: new Map<string, RevenueSlice>(),
    };
    bucket.totalAmount += entry.subtotalEur;

    const barberRow = bucket.byBarber.get(entry.barberId) ?? {
      barberId: entry.barberId,
      barberName: entry.barberName,
      amount: 0,
    };
    barberRow.amount += entry.subtotalEur;
    bucket.byBarber.set(entry.barberId, barberRow);
    map.set(hour, bucket);
  }

  return Array.from(map.entries())
    .map(([hour, bucket]) => ({
      hour,
      totalAmount: roundCurrency(bucket.totalAmount),
      byBarber: Array.from(bucket.byBarber.values())
        .map((slice) => ({
          ...slice,
          amount: roundCurrency(slice.amount),
        }))
        .sort((a, b) => b.amount - a.amount || a.barberName.localeCompare(b.barberName, "es")),
    }))
    .sort((a, b) => a.hour - b.hour);
}

function buildServiceStats(entries: NotebookEntry[]): UsageRow[] {
  const map = new Map<string, UsageRow>();

  for (const entry of entries) {
    const bucket = map.get(entry.serviceId) ?? {
      key: entry.serviceId,
      label: entry.serviceName,
      total: 0,
      revenue: 0,
    };
    bucket.total += 1;
    bucket.revenue += entry.servicePriceEur;
    map.set(entry.serviceId, bucket);
  }

  return Array.from(map.values())
    .map((row) => ({
      ...row,
      revenue: roundCurrency(row.revenue),
    }))
    .sort((a, b) => b.total - a.total || b.revenue - a.revenue || a.label.localeCompare(b.label, "es"));
}

function buildExtraStats(entries: NotebookEntry[]): UsageRow[] {
  const map = new Map<string, UsageRow>();

  for (const entry of entries) {
    if (!entry.extraServiceId || !entry.extraServiceName) {
      continue;
    }

    const bucket = map.get(entry.extraServiceId) ?? {
      key: entry.extraServiceId,
      label: entry.extraServiceName,
      total: 0,
      revenue: 0,
    };
    bucket.total += 1;
    bucket.revenue += entry.extraServicePriceEur;
    map.set(entry.extraServiceId, bucket);
  }

  return Array.from(map.values())
    .map((row) => ({
      ...row,
      revenue: roundCurrency(row.revenue),
    }))
    .sort((a, b) => b.total - a.total || b.revenue - a.revenue || a.label.localeCompare(b.label, "es"));
}

function parseScope(value: string | null): Scope {
  return value === "week" || value === "month" ? value : "day";
}

export async function GET(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const url = new URL(request.url);
  const date = url.searchParams.get("date")?.trim() ?? getTodayInMadrid();
  if (!isValidDateInput(date)) {
    return NextResponse.json({ error: "Fecha inválida." }, { status: 400 });
  }

  const scope = parseScope(url.searchParams.get("scope"));
  const dayRange = { startDate: date, endDate: date };
  const week = weekRange(date);
  const month = monthRange(date);

  const [barbers, dayEntries, weekEntries, monthEntries] = await Promise.all([
    listBarbersAdmin(),
    listNotebookEntries(dayRange),
    listNotebookEntries(week),
    listNotebookEntries(month),
  ]);

  const selectedEntries = scope === "month" ? monthEntries : scope === "week" ? weekEntries : dayEntries;
  const byBarberDay = summarizeByBarber(dayEntries);
  const byBarberWeek = summarizeByBarber(weekEntries);
  const byBarberMonth = summarizeByBarber(monthEntries);

  return NextResponse.json({
    date,
    scope,
    barbers: barbers.map((barber) => ({
      id: barber.id,
      name: barber.name,
      active: barber.active,
    })),
    entries: selectedEntries,
    analytics: {
      day: summarize(dayEntries),
      week: summarize(weekEntries),
      month: summarize(monthEntries),
      summarySelected: summarize(selectedEntries),
      byBarberDay,
      byBarberWeek,
      byBarberMonth,
      byBarberSelected: scope === "month" ? byBarberMonth : scope === "week" ? byBarberWeek : byBarberDay,
      hourlyDay: buildHourlyData(dayEntries),
      timelineSelected: buildTimeline(selectedEntries),
      revenueByDateSelected: buildRevenueByDate(selectedEntries),
      revenueByHourDay: buildRevenueByHour(dayEntries),
      serviceStatsSelected: buildServiceStats(selectedEntries),
      extraStatsSelected: buildExtraStats(selectedEntries),
      ranges: {
        day: dayRange,
        week,
        month,
      },
    },
    nearbyDates: {
      prev: addDays(date, -1),
      next: addDays(date, 1),
    },
  });
}
