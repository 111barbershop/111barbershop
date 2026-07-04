import { NextResponse } from "next/server";
import { hashBarberPin } from "@/lib/barber-auth";
import { isAdminRequest } from "@/lib/admin-request";
import { getBarberById, upsertBarberPinHash } from "@/lib/db";

export const dynamic = "force-dynamic";

const DEFAULT_PIN = "1111";

type ResetPinPayload = {
  barberId?: string;
};

export async function POST(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const payload = (await request.json()) as ResetPinPayload;
  const barberId = payload.barberId?.trim() ?? "";
  if (!barberId) {
    return NextResponse.json({ error: "Barbero inválido." }, { status: 400 });
  }

  const barber = await getBarberById(barberId);
  if (!barber) {
    return NextResponse.json({ error: "Barbero no encontrado." }, { status: 404 });
  }

  const hash = await hashBarberPin(barberId, DEFAULT_PIN);
  await upsertBarberPinHash(barberId, hash);

  return NextResponse.json({
    ok: true,
    message: `PIN reseteado para ${barber.name}. Nuevo PIN: ${DEFAULT_PIN}`,
  });
}
