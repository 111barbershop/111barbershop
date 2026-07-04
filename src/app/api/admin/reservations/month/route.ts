import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import { listReservationCountsByDateRange } from "@/lib/db";

export const dynamic = "force-dynamic";

function getMonthRange(month: string): { startDate: string; endDate: string } | null {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return null;
  }

  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const monthNumber = Number(monthStr);
  if (!Number.isInteger(year) || !Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > 12) {
    return null;
  }

  const startDate = `${yearStr}-${monthStr}-01`;
  const endDateObject = new Date(Date.UTC(year, monthNumber, 0, 12, 0, 0));
  const endDate = endDateObject.toISOString().slice(0, 10);

  return { startDate, endDate };
}

export async function GET(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const url = new URL(request.url);
  const month = url.searchParams.get("month")?.trim() ?? "";
  const monthRange = getMonthRange(month);
  if (!monthRange) {
    return NextResponse.json({ error: "Mes inválido. Usa formato YYYY-MM." }, { status: 400 });
  }

  const counts = await listReservationCountsByDateRange(monthRange);
  return NextResponse.json({
    month,
    startDate: monthRange.startDate,
    endDate: monthRange.endDate,
    counts,
  });
}
