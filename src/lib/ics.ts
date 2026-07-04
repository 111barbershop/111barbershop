import { minuteToTime } from "@/lib/time";
import type { Reservation } from "@/lib/types";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toUtcTimestamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(
    date.getUTCHours(),
  )}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function toLocalDateTime(date: string, minute: number): string {
  const compact = date.replaceAll("-", "");
  const [hours, mins] = minuteToTime(minute).split(":");
  return `${compact}T${hours}${mins}00`;
}

function escapeIcsText(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\n", "\\n");
}

export function buildDayIcs(params: { date: string; reservations: Reservation[] }): string {
  const dayReservations = params.reservations.filter((reservation) => reservation.appointmentDate === params.date);
  return buildReservationsIcs({
    reservations: dayReservations,
    calendarName: `111 Barbershop ${params.date}`,
  });
}

export function buildReservationsIcs(params: { reservations: Reservation[]; calendarName?: string }): string {
  const nowUtc = toUtcTimestamp(new Date());

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//111 Barbershop//Agenda//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(params.calendarName ?? "111 Barbershop")}`,
    "X-WR-TIMEZONE:Europe/Madrid",
  ];

  for (const reservation of params.reservations) {
    if (reservation.status === "cancelled") {
      continue;
    }

    const title = escapeIcsText(`111 - ${reservation.serviceName} (${reservation.barberName})`);
    const description = escapeIcsText(
      `Cliente: ${reservation.customerName}\\nTel: ${reservation.customerPhone}${
        reservation.notes ? `\\nNotas: ${reservation.notes}` : ""
      }`,
    );

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${reservation.id}@111barbershop`);
    lines.push(`DTSTAMP:${nowUtc}`);
    lines.push(`DTSTART;TZID=Europe/Madrid:${toLocalDateTime(reservation.appointmentDate, reservation.startMinute)}`);
    lines.push(`DTEND;TZID=Europe/Madrid:${toLocalDateTime(reservation.appointmentDate, reservation.endMinute)}`);
    lines.push(`SUMMARY:${title}`);
    lines.push(`DESCRIPTION:${description}`);
    lines.push("LOCATION:111 Barbershop");
    lines.push("STATUS:CONFIRMED");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");

  return `${lines.join("\r\n")}\r\n`;
}
