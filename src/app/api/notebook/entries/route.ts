import { NextResponse } from "next/server";
import { getBarberIdFromRequest } from "@/lib/barber-request";
import {
  createNotebookEntry,
  deleteNotebookEntry,
  getExtraServiceById,
  getNotebookEntryById,
  getReservationById,
  getServiceByIdAny,
  updateNotebookEntry,
} from "@/lib/db";
import { getTodayInMadrid, isValidDateInput, isValidTimeInput, minuteToTime, timeToMinute } from "@/lib/time";
import type { PaymentMethod } from "@/lib/types";

export const dynamic = "force-dynamic";

type CreateEntryPayload = {
  entryId?: string;
  serviceId?: string;
  extraServiceId?: string;
  reservationId?: string;
  date?: string;
  startTime?: string;
  customerName?: string;
  customerPhone?: string;
  tipEur?: number | string;
  paymentMethod?: PaymentMethod;
  notes?: string;
};

function safeString(value: unknown, max = 120): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function safeNullableString(value: unknown, max = 120): string | null {
  const trimmed = safeString(value, max);
  return trimmed ? trimmed : null;
}

function parseTipEur(value: unknown): number | null {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) {
    return null;
  }

  const rounded = Math.round(numeric * 100) / 100;
  if (rounded < 0 || rounded > 500) {
    return null;
  }

  return rounded;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function isPaymentMethod(value: unknown): value is PaymentMethod {
  return value === "cash" || value === "card";
}

export async function POST(request: Request) {
  const barberId = await getBarberIdFromRequest(request);
  if (!barberId) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const payload = (await request.json()) as CreateEntryPayload;
  const reservationId = safeNullableString(payload.reservationId, 80);
  const extraServiceId = safeNullableString(payload.extraServiceId, 80);
  const tipEur = parseTipEur(payload.tipEur);

  if (tipEur === null) {
    return NextResponse.json({ error: "Propina inválida." }, { status: 400 });
  }

  const paymentMethod = payload.paymentMethod;
  if (!isPaymentMethod(paymentMethod)) {
    return NextResponse.json({ error: "Método de pago inválido." }, { status: 400 });
  }

  const notes = safeNullableString(payload.notes, 400);

  let serviceId = "";
  let appointmentDate = "";
  let startMinute = 0;
  let customerName = "";
  let customerPhone: string | null = null;

  if (reservationId) {
    const reservation = await getReservationById(reservationId);
    if (!reservation) {
      return NextResponse.json({ error: "Reserva no encontrada." }, { status: 404 });
    }

    if (reservation.barberId !== barberId) {
      return NextResponse.json({ error: "La reserva no pertenece a este barbero." }, { status: 403 });
    }

    if (reservation.status === "cancelled") {
      return NextResponse.json({ error: "No puedes registrar una reserva cancelada." }, { status: 400 });
    }

    serviceId = reservation.serviceId;
    appointmentDate = reservation.appointmentDate;
    startMinute = reservation.startMinute;
    customerName = reservation.customerName || "Sin nombre";
    customerPhone = reservation.customerPhone || null;
  } else {
    serviceId = safeString(payload.serviceId, 80);
    appointmentDate = safeString(payload.date, 10);
    const startTime = safeString(payload.startTime, 5);
    customerName = safeString(payload.customerName, 120) || "Sin nombre";
    customerPhone = safeNullableString(payload.customerPhone, 30);

    if (!serviceId || !appointmentDate || !startTime) {
      return NextResponse.json({ error: "Faltan servicio, fecha u hora." }, { status: 400 });
    }

    if (!isValidDateInput(appointmentDate) || !isValidTimeInput(startTime)) {
      return NextResponse.json({ error: "Fecha u hora inválida." }, { status: 400 });
    }

    if (customerPhone && (customerPhone.length < 6 || customerPhone.length > 20)) {
      return NextResponse.json({ error: "Teléfono de cliente inválido." }, { status: 400 });
    }

    startMinute = timeToMinute(startTime);

  }

  const service = await getServiceByIdAny(serviceId);
  if (!service) {
    return NextResponse.json({ error: "Servicio no encontrado." }, { status: 404 });
  }

  let extraServicePriceEur = 0;
  if (extraServiceId) {
    const extraService = await getExtraServiceById(extraServiceId);
    if (!extraService) {
      return NextResponse.json({ error: "Servicio extra no encontrado." }, { status: 404 });
    }
    extraServicePriceEur = extraService.priceEur;
  }

  const servicePriceEur = service.priceEur;
  const subtotalEur = roundCurrency(servicePriceEur + extraServicePriceEur);
  const totalPaidEur = roundCurrency(subtotalEur + tipEur);
  const entryId = crypto.randomUUID();

  try {
    const wasCreated = await createNotebookEntry({
      id: entryId,
      barberId,
      serviceId,
      extraServiceId,
      servicePriceEur,
      extraServicePriceEur,
      subtotalEur,
      reservationId,
      appointmentDate,
      startMinute,
      customerName,
      customerPhone,
      tipEur,
      totalPaidEur,
      paymentMethod,
      notes,
    });

    if (!wasCreated) {
      return NextResponse.json({ error: "Esta reserva ya fue apuntada en notebook." }, { status: 409 });
    }
  } catch {
    return NextResponse.json({ error: "No se pudo guardar el registro." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    entry: {
      id: entryId,
      reservationId,
      appointmentDate,
      startTime: minuteToTime(startMinute),
      customerName,
      servicePriceEur,
      extraServicePriceEur,
      subtotalEur,
      tipEur,
      totalPaidEur,
      paymentMethod,
      extraServiceId,
    },
  });
}

export async function PATCH(request: Request) {
  const barberId = await getBarberIdFromRequest(request);
  if (!barberId) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const payload = (await request.json()) as CreateEntryPayload;
  const entryId = safeString(payload.entryId, 80);
  if (!entryId) {
    return NextResponse.json({ error: "Registro inválido." }, { status: 400 });
  }

  const existing = await getNotebookEntryById({ id: entryId, barberId });
  if (!existing) {
    return NextResponse.json({ error: "Registro no encontrado." }, { status: 404 });
  }

  const today = getTodayInMadrid();
  if (existing.appointmentDate !== today) {
    return NextResponse.json({ error: "Solo puedes editar registros del día actual." }, { status: 403 });
  }

  const hasExtraServiceField = Object.prototype.hasOwnProperty.call(payload, "extraServiceId");
  const hasCustomerPhoneField = Object.prototype.hasOwnProperty.call(payload, "customerPhone");
  const hasNotesField = Object.prototype.hasOwnProperty.call(payload, "notes");

  const nextServiceId = safeString(payload.serviceId, 80) || existing.serviceId;
  const nextExtraServiceId = hasExtraServiceField
    ? safeNullableString(payload.extraServiceId, 80)
    : existing.extraServiceId;
  const nextStartTime = safeString(payload.startTime, 5) || minuteToTime(existing.startMinute);
  const nextCustomerName = safeString(payload.customerName, 120) || existing.customerName || "Sin nombre";
  const nextCustomerPhone = hasCustomerPhoneField
    ? safeNullableString(payload.customerPhone, 30)
    : existing.customerPhone;
  const nextTip = payload.tipEur === undefined ? existing.tipEur : parseTipEur(payload.tipEur);
  const nextPaymentMethod = payload.paymentMethod ?? existing.paymentMethod;
  const nextNotes = hasNotesField ? safeNullableString(payload.notes, 400) : existing.notes;

  if (!isValidTimeInput(nextStartTime)) {
    return NextResponse.json({ error: "Hora inválida." }, { status: 400 });
  }

  if (nextCustomerPhone && (nextCustomerPhone.length < 6 || nextCustomerPhone.length > 20)) {
    return NextResponse.json({ error: "Teléfono de cliente inválido." }, { status: 400 });
  }

  if (nextTip === null) {
    return NextResponse.json({ error: "Propina inválida." }, { status: 400 });
  }

  if (!isPaymentMethod(nextPaymentMethod)) {
    return NextResponse.json({ error: "Método de pago inválido." }, { status: 400 });
  }

  let servicePriceEur = existing.servicePriceEur;
  if (nextServiceId !== existing.serviceId) {
    const service = await getServiceByIdAny(nextServiceId);
    if (!service) {
      return NextResponse.json({ error: "Servicio no encontrado." }, { status: 404 });
    }
    servicePriceEur = service.priceEur;
  }

  let extraServicePriceEur = existing.extraServicePriceEur;
  if (nextExtraServiceId !== existing.extraServiceId) {
    extraServicePriceEur = 0;
    if (nextExtraServiceId) {
      const extraService = await getExtraServiceById(nextExtraServiceId);
      if (!extraService) {
        return NextResponse.json({ error: "Servicio extra no encontrado." }, { status: 404 });
      }
      extraServicePriceEur = extraService.priceEur;
    }
  }

  const subtotalEur = roundCurrency(servicePriceEur + extraServicePriceEur);
  const totalPaidEur = roundCurrency(subtotalEur + nextTip);

  const wasUpdated = await updateNotebookEntry({
    id: existing.id,
    barberId,
    appointmentDate: today,
    serviceId: nextServiceId,
    extraServiceId: nextExtraServiceId,
    servicePriceEur,
    extraServicePriceEur,
    subtotalEur,
    startMinute: timeToMinute(nextStartTime),
    customerName: nextCustomerName,
    customerPhone: nextCustomerPhone,
    tipEur: nextTip,
    totalPaidEur,
    paymentMethod: nextPaymentMethod,
    notes: nextNotes,
  });

  if (!wasUpdated) {
    return NextResponse.json({ error: "No se pudo actualizar el registro." }, { status: 409 });
  }

  return NextResponse.json({
    ok: true,
    message: "Registro actualizado.",
  });
}

export async function DELETE(request: Request) {
  const barberId = await getBarberIdFromRequest(request);
  if (!barberId) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const payload = (await request.json()) as CreateEntryPayload;
  const entryId = safeString(payload.entryId, 80);
  if (!entryId) {
    return NextResponse.json({ error: "Registro inválido." }, { status: 400 });
  }

  const existing = await getNotebookEntryById({ id: entryId, barberId });
  if (!existing) {
    return NextResponse.json({ error: "Registro no encontrado." }, { status: 404 });
  }

  const today = getTodayInMadrid();
  if (existing.appointmentDate !== today) {
    return NextResponse.json({ error: "Solo puedes borrar registros del día actual." }, { status: 403 });
  }

  const wasDeleted = await deleteNotebookEntry({
    id: existing.id,
    barberId,
    appointmentDate: today,
  });

  if (!wasDeleted) {
    return NextResponse.json({ error: "No se pudo borrar el registro." }, { status: 409 });
  }

  return NextResponse.json({
    ok: true,
    message: "Registro eliminado.",
  });
}
