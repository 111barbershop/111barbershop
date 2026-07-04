import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import { listReservationsByDate } from "@/lib/db";
import { buildDayIcs } from "@/lib/ics";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const url = new URL(request.url);
  const date = url.searchParams.get("date")?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Fecha inválida. Usa YYYY-MM-DD." }, { status: 400 });
  }

  const reservations = await listReservationsByDate(date);
  const ics = buildDayIcs({
    date,
    reservations,
  });

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="111-agenda-${date}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
