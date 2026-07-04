import { NextResponse } from "next/server";
import {
  getBarberById,
  getServiceById,
  getWorkingWindowForDateFromDb,
  listBlockedRanges,
} from "@/lib/db";
import { buildAvailabilitySlots, buildDailySlotStates, isValidDateInput } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const barberId = url.searchParams.get("barberId")?.trim();
  const serviceId = url.searchParams.get("serviceId")?.trim();
  const date = url.searchParams.get("date")?.trim();

  if (!barberId || !serviceId || !date || !isValidDateInput(date)) {
    return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
  }

  const [barber, service] = await Promise.all([getBarberById(barberId), getServiceById(serviceId)]);
  if (!barber || !service) {
    return NextResponse.json({ error: "Barbero o servicio no encontrado." }, { status: 404 });
  }

  const blockedRanges = await listBlockedRanges({
    barberId,
    appointmentDate: date,
  });

  const workingWindow = await getWorkingWindowForDateFromDb(date);
  const slotStates = buildDailySlotStates({
    date,
    workingWindow,
    durationMinutes: service.durationMinutes,
    blockedRanges,
  });

  const slots = workingWindow
    ? buildAvailabilitySlots({
        date,
        workingWindow,
        durationMinutes: service.durationMinutes,
        blockedRanges,
      })
    : [];

  return NextResponse.json(
    {
      slots,
      slotStates,
      workingWindow,
      barber,
      service,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
