import { NextResponse } from "next/server";
import { getCalendarSyncToken } from "@/lib/admin-auth";
import { listReservationsByDateRange } from "@/lib/db";
import { buildReservationsIcs } from "@/lib/ics";
import { getTodayInMadrid } from "@/lib/time";

export const dynamic = "force-dynamic";

function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";
  const expectedToken = await getCalendarSyncToken();
  if (!token || token !== expectedToken) {
    return NextResponse.json({ error: "Token inválido." }, { status: 401 });
  }

  const startDate = getTodayInMadrid();
  const endDate = addDays(startDate, 365);
  const reservations = await listReservationsByDateRange({ startDate, endDate });

  const ics = buildReservationsIcs({
    reservations,
    calendarName: "111 Barbershop (Sync)",
  });

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
