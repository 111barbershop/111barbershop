import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import { listReservationsByDate } from "@/lib/db";
import { getTodayInMadrid, isValidDateInput, minuteToTime } from "@/lib/time";

export const dynamic = "force-dynamic";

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

  const reservations = await listReservationsByDate(date);

  return NextResponse.json({
    date,
    reservations: reservations.map((reservation) => ({
      ...reservation,
      startTime: minuteToTime(reservation.startMinute),
      endTime: minuteToTime(reservation.endMinute),
    })),
  });
}
