import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import {
  deleteNotebookEntryAdmin,
  getBarberById,
  getExtraServiceById,
  getNotebookEntryByIdAdmin,
  getServiceByIdAny,
  updateNotebookEntryAdmin,
} from "@/lib/db";
import { isValidDateInput, isValidTimeInput, timeToMinute } from "@/lib/time";
import type { PaymentMethod } from "@/lib/types";

export const dynamic = "force-dynamic";

type AdminEntryPayload = {
  entryId?: string;
  barberId?: string;
  serviceId?: string;
  extraServiceId?: string;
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

export async function PATCH(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const payload = (await request.json()) as AdminEntryPayload;
  const entryId = safeString(payload.entryId, 80);
  if (!entryId) {
    return NextResponse.json({ error: "Registro inválido." }, { status: 400 });
  }

  const existing = await getNotebookEntryByIdAdmin(entryId);
  if (!existing) {
    return NextResponse.json({ error: "Registro no encontrado." }, { status: 404 });
  }

  const hasExtraServiceField = Object.prototype.hasOwnProperty.call(payload, "extraServiceId");
  const hasCustomerPhoneField = Object.prototype.hasOwnProperty.call(payload, "customerPhone");
  const hasNotesField = Object.prototype.hasOwnProperty.call(payload, "notes");

  const nextBarberId = safeString(payload.barberId, 80) || existing.barberId;
  const nextServiceId = safeString(payload.serviceId, 80) || existing.serviceId;
  const nextExtraServiceId = hasExtraServiceField
    ? safeNullableString(payload.extraServiceId, 80)
    : existing.extraServiceId;
  const nextDate = safeString(payload.date, 10) || existing.appointmentDate;
  const nextStartTime = safeString(payload.startTime, 5) || `${String(Math.floor(existing.startMinute / 60)).padStart(2, "0")}:${String(existing.startMinute % 60).padStart(2, "0")}`;
  const nextCustomerName = safeString(payload.customerName, 120) || existing.customerName || "Sin nombre";
  const nextCustomerPhone = hasCustomerPhoneField
    ? safeNullableString(payload.customerPhone, 30)
    : existing.customerPhone;
  const nextTip = payload.tipEur === undefined ? existing.tipEur : parseTipEur(payload.tipEur);
  const nextPaymentMethod = payload.paymentMethod ?? existing.paymentMethod;
  const nextNotes = hasNotesField ? safeNullableString(payload.notes, 400) : existing.notes;

  if (!isValidDateInput(nextDate) || !isValidTimeInput(nextStartTime)) {
    return NextResponse.json({ error: "Fecha u hora inválida." }, { status: 400 });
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

  if (nextBarberId !== existing.barberId) {
    const barber = await getBarberById(nextBarberId);
    if (!barber) {
      return NextResponse.json({ error: "Barbero no encontrado." }, { status: 404 });
    }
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

  const wasUpdated = await updateNotebookEntryAdmin({
    id: existing.id,
    barberId: nextBarberId,
    appointmentDate: nextDate,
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
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const payload = (await request.json()) as AdminEntryPayload;
  const entryId = safeString(payload.entryId, 80);
  if (!entryId) {
    return NextResponse.json({ error: "Registro inválido." }, { status: 400 });
  }

  const existing = await getNotebookEntryByIdAdmin(entryId);
  if (!existing) {
    return NextResponse.json({ error: "Registro no encontrado." }, { status: 404 });
  }

  const wasDeleted = await deleteNotebookEntryAdmin(existing.id);
  if (!wasDeleted) {
    return NextResponse.json({ error: "No se pudo borrar el registro." }, { status: 409 });
  }

  return NextResponse.json({
    ok: true,
    message: "Registro eliminado.",
  });
}
