import { NextResponse } from "next/server";
import {
  createReservation,
  getBarberById,
  getServiceById,
  getWorkingWindowForDateFromDb,
  listBlockedRanges,
} from "@/lib/db";
import {
  buildGoogleCalendarUrl,
  isValidDateInput,
  isValidTimeInput,
  minuteToTime,
  timeToMinute,
} from "@/lib/time";

export const dynamic = "force-dynamic";

type ReservationPayload = {
  barberId?: string;
  serviceId?: string;
  date?: string;
  time?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  notes?: string;
};

function cleanNullable(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function POST(request: Request) {
  const payload = (await request.json()) as ReservationPayload;

  const barberId = payload.barberId?.trim();
  const serviceId = payload.serviceId?.trim();
  const date = payload.date?.trim();
  const time = payload.time?.trim();
  const customerName = payload.customerName?.trim();
  const customerPhone = payload.customerPhone?.trim();

  if (!barberId || !serviceId || !date || !time || !customerName || !customerPhone) {
    return NextResponse.json({ error: "Faltan campos obligatorios." }, { status: 400 });
  }

  if (!isValidDateInput(date) || !isValidTimeInput(time)) {
    return NextResponse.json({ error: "Fecha u hora inválida." }, { status: 400 });
  }

  if (customerName.length < 2 || customerName.length > 80) {
    return NextResponse.json({ error: "Nombre no válido." }, { status: 400 });
  }

  if (customerPhone.length < 6 || customerPhone.length > 20) {
    return NextResponse.json({ error: "Teléfono no válido." }, { status: 400 });
  }

  const [barber, service] = await Promise.all([getBarberById(barberId), getServiceById(serviceId)]);

  if (!barber || !service) {
    return NextResponse.json({ error: "Barbero o servicio no encontrado." }, { status: 404 });
  }

  const workingWindow = await getWorkingWindowForDateFromDb(date);
  if (!workingWindow) {
    return NextResponse.json({ error: "La barbería está cerrada ese día." }, { status: 400 });
  }

  const startMinute = timeToMinute(time);
  const endMinute = startMinute + service.durationMinutes;

  if (startMinute < workingWindow.startMinute || endMinute > workingWindow.endMinute) {
    return NextResponse.json({ error: "Horario fuera del horario comercial." }, { status: 400 });
  }

  const blockedRanges = await listBlockedRanges({
    barberId,
    appointmentDate: date,
  });

  const overlaps = blockedRanges.some(
    (blocked) => startMinute < blocked.endMinute && endMinute > blocked.startMinute,
  );
  if (overlaps) {
    return NextResponse.json({ error: "Ese horario ya no está disponible." }, { status: 409 });
  }

  const reservationId = crypto.randomUUID();
  const wasCreated = await createReservation({
    id: reservationId,
    barberId,
    serviceId,
    customerName,
    customerPhone,
    customerEmail: cleanNullable(payload.customerEmail),
    notes: cleanNullable(payload.notes),
    appointmentDate: date,
    startMinute,
    endMinute,
    status: "confirmed",
  });

  if (!wasCreated) {
    return NextResponse.json({ error: "Ese horario acaba de ocuparse. Elige otro." }, { status: 409 });
  }

  const googleCalendarUrl = buildGoogleCalendarUrl({
    date,
    startMinute,
    endMinute,
    barberName: barber.name,
    serviceName: service.name,
  });

  return NextResponse.json({
    ok: true,
    reservation: {
      id: reservationId,
      date,
      time: minuteToTime(startMinute),
      endTime: minuteToTime(endMinute),
      barberName: barber.name,
      serviceName: service.name,
      customerName,
      googleCalendarUrl,
    },
  });
}
