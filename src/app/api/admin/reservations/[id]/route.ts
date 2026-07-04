import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import { updateReservationStatus } from "@/lib/db";
import type { ReservationStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

type UpdatePayload = {
  status?: ReservationStatus;
};

function isValidStatus(value: string | undefined): value is ReservationStatus {
  return value === "pending" || value === "confirmed" || value === "cancelled";
}

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ id: string }>;
  },
) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Id inválido." }, { status: 400 });
  }

  const payload = (await request.json()) as UpdatePayload;
  if (!isValidStatus(payload.status)) {
    return NextResponse.json({ error: "Estado inválido." }, { status: 400 });
  }

  const updated = await updateReservationStatus({
    id,
    status: payload.status,
  });

  if (!updated) {
    return NextResponse.json({ error: "Reserva no encontrada." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
