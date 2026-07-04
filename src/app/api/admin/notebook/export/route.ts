import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import { listAllNotebookEntries, listNotebookEntries } from "@/lib/db";
import { getTodayInMadrid, isValidDateInput, minuteToTime } from "@/lib/time";

export const dynamic = "force-dynamic";

type Scope = "day" | "week" | "month";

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
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: addDays(start.toISOString().slice(0, 10), 6),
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

function parseScope(value: string | null): Scope {
  return value === "week" || value === "month" ? value : "day";
}

function escapeCsv(value: string | number | null | undefined): string {
  const safe = value === null || value === undefined ? "" : String(value);
  const escaped = safe.replaceAll('"', '""');
  return `"${escaped}"`;
}

export async function GET(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "period" ? "period" : "all";
  const date = url.searchParams.get("date")?.trim() ?? getTodayInMadrid();
  const scope = parseScope(url.searchParams.get("scope"));

  if (mode === "period" && !isValidDateInput(date)) {
    return NextResponse.json({ error: "Fecha inválida." }, { status: 400 });
  }

  const range =
    scope === "month" ? monthRange(date) : scope === "week" ? weekRange(date) : { startDate: date, endDate: date };

  const entries =
    mode === "all"
      ? await listAllNotebookEntries()
      : await listNotebookEntries({
          startDate: range.startDate,
          endDate: range.endDate,
        });

  const lines = [
    [
      "id",
      "fecha",
      "hora",
      "barbero",
      "cliente",
      "servicio",
      "precio_servicio",
      "extra",
      "precio_extra",
      "subtotal_barberia",
      "metodo_pago",
      "propina_aparte",
      "total_entregado_cliente",
      "telefono",
      "notas",
      "creado_en",
    ]
      .map(escapeCsv)
      .join(","),
  ];

  for (const entry of entries) {
    lines.push(
      [
        entry.id,
        entry.appointmentDate,
        minuteToTime(entry.startMinute),
        entry.barberName,
        entry.customerName,
        entry.serviceName,
        entry.servicePriceEur.toFixed(2),
        entry.extraServiceName ?? "",
        entry.extraServicePriceEur.toFixed(2),
        entry.subtotalEur.toFixed(2),
        entry.paymentMethod,
        entry.tipEur.toFixed(2),
        entry.totalPaidEur.toFixed(2),
        entry.customerPhone ?? "",
        entry.notes ?? "",
        entry.createdAt,
      ]
        .map(escapeCsv)
        .join(","),
    );
  }

  const filename =
    mode === "all" ? "notebook-registros-todos.csv" : `notebook-registros-${range.startDate}-${range.endDate}.csv`;

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
