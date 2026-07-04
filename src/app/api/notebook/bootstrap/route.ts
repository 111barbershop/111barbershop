import { NextResponse } from "next/server";
import {
  getWorkingWindowForDateFromDb,
  listExtraServices,
  listNotebookEntries,
  listNotebookSuggestions,
  listReservationsByDate,
  listServices,
} from "@/lib/db";
import { getBarberIdFromRequest } from "@/lib/barber-request";
import { getCurrentMinuteInMadrid, getTodayInMadrid, isValidDateInput } from "@/lib/time";
import type { NotebookEntry, NotebookReservationSuggestion, Reservation } from "@/lib/types";

export const dynamic = "force-dynamic";

function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekRange(date: string): { startDate: string; endDate: string } {
  const [year, month, day] = date.split("-").map(Number);
  const current = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const dayOfWeek = current.getUTCDay(); // 0 sunday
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

function summarize(entries: NotebookEntry[]): {
  total: number;
  tips: number;
  cash: number;
  card: number;
  cashAmount: number;
  cardAmount: number;
  totalAmount: number;
} {
  let tips = 0;
  let cash = 0;
  let card = 0;
  let cashAmount = 0;
  let cardAmount = 0;

  for (const entry of entries) {
    tips += entry.tipEur;
    if (entry.paymentMethod === "cash") {
      cash += 1;
      cashAmount += entry.subtotalEur;
    } else if (entry.paymentMethod === "card") {
      card += 1;
      cardAmount += entry.subtotalEur;
    }
  }

  return {
    total: entries.length,
    tips: roundCurrency(tips),
    cash,
    card,
    cashAmount: roundCurrency(cashAmount),
    cardAmount: roundCurrency(cardAmount),
    totalAmount: roundCurrency(cashAmount + cardAmount),
  };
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

function buildUpcomingReservations(params: {
  date: string;
  today: string;
  nowMinute: number;
  reservations: Reservation[];
  loggedReservationIds: Set<string>;
}): NotebookReservationSuggestion[] {
  const futureReservations = params.reservations.filter((reservation) => {
    if (params.loggedReservationIds.has(reservation.id)) {
      return false;
    }

    if (params.date < params.today) {
      return false;
    }

    if (params.date === params.today && reservation.startMinute < params.nowMinute) {
      return false;
    }

    return reservation.status === "pending" || reservation.status === "confirmed";
  });

  return futureReservations.slice(0, 3).map((reservation) => ({
    reservationId: reservation.id,
    appointmentDate: reservation.appointmentDate,
    startMinute: reservation.startMinute,
    customerName: reservation.customerName,
    customerPhone: reservation.customerPhone,
    serviceId: reservation.serviceId,
    serviceName: reservation.serviceName,
  }));
}

function buildSchedule(params: {
  date: string;
  today: string;
  nowMinute: number;
  workingWindow: { startMinute: number; endMinute: number } | null;
}) {
  if (!params.workingWindow) {
    return {
      isClosed: true,
      isBeforeOpen: false,
      isPastClose: false,
      openMinute: null,
      closeMinute: null,
      minutesUntilClose: null,
    };
  }

  const { startMinute, endMinute } = params.workingWindow;
  if (params.date !== params.today) {
    return {
      isClosed: false,
      isBeforeOpen: false,
      isPastClose: false,
      openMinute: startMinute,
      closeMinute: endMinute,
      minutesUntilClose: null,
    };
  }

  if (params.nowMinute < startMinute) {
    return {
      isClosed: false,
      isBeforeOpen: true,
      isPastClose: false,
      openMinute: startMinute,
      closeMinute: endMinute,
      minutesUntilClose: null,
    };
  }

  if (params.nowMinute >= endMinute) {
    return {
      isClosed: false,
      isBeforeOpen: false,
      isPastClose: true,
      openMinute: startMinute,
      closeMinute: endMinute,
      minutesUntilClose: 0,
    };
  }

  return {
    isClosed: false,
    isBeforeOpen: false,
    isPastClose: false,
    openMinute: startMinute,
    closeMinute: endMinute,
    minutesUntilClose: endMinute - params.nowMinute,
  };
}

export async function GET(request: Request) {
  const barberId = await getBarberIdFromRequest(request);
  if (!barberId) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const url = new URL(request.url);
  const date = url.searchParams.get("date")?.trim() ?? getTodayInMadrid();
  if (!isValidDateInput(date)) {
    return NextResponse.json({ error: "Fecha inválida." }, { status: 400 });
  }

  const today = getTodayInMadrid();
  const nowMinute = getCurrentMinuteInMadrid();
  const dayRange = { startDate: date, endDate: date };
  const week = weekRange(date);
  const month = monthRange(date);

  const [services, extraServices, suggestions, dayEntries, weekEntries, monthEntries, dayReservations, workingWindow] = await Promise.all([
    listServices(),
    listExtraServices(),
    listNotebookSuggestions({ barberId, date, limit: 3 }),
    listNotebookEntries({ ...dayRange, barberId }),
    listNotebookEntries({ ...week, barberId }),
    listNotebookEntries({ ...month, barberId }),
    listReservationsByDate(date),
    getWorkingWindowForDateFromDb(date),
  ]);

  const loggedReservationIds = new Set(
    dayEntries.flatMap((entry) => (entry.reservationId ? [entry.reservationId] : [])),
  );
  const pendingReservations = dayReservations.filter(
    (reservation) =>
      reservation.barberId === barberId &&
      (reservation.status === "pending" || reservation.status === "confirmed") &&
      !loggedReservationIds.has(reservation.id),
  );

  return NextResponse.json({
    barberId,
    date,
    services,
    extraServices,
    suggestions,
    entries: dayEntries,
    analytics: {
      day: summarize(dayEntries),
      week: summarize(weekEntries),
      month: summarize(monthEntries),
      hourly: buildHourlyData(dayEntries),
      remainingReservations: pendingReservations.length,
      upcomingReservations: buildUpcomingReservations({
        date,
        today,
        nowMinute,
        reservations: pendingReservations,
        loggedReservationIds,
      }),
      schedule: buildSchedule({
        date,
        today,
        nowMinute,
        workingWindow,
      }),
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
