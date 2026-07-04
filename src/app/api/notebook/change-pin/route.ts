import { NextResponse } from "next/server";
import { hashBarberPin, validateNewPin, verifyBarberPin } from "@/lib/barber-auth";
import { getBarberPinHash, upsertBarberPinHash } from "@/lib/db";
import { getBarberIdFromRequest } from "@/lib/barber-request";

export const dynamic = "force-dynamic";

type ChangePinPayload = {
  currentPin?: string;
  newPin?: string;
};

const DEFAULT_PIN = "1111";

export async function POST(request: Request) {
  const barberId = await getBarberIdFromRequest(request);
  if (!barberId) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const payload = (await request.json()) as ChangePinPayload;
  const currentPin = payload.currentPin?.trim() ?? "";
  const newPin = payload.newPin?.trim() ?? "";

  const pinValidation = validateNewPin(newPin);
  if (!pinValidation.ok) {
    return NextResponse.json({ error: pinValidation.error ?? "PIN inválido." }, { status: 400 });
  }

  let pinHash = await getBarberPinHash(barberId);
  if (!pinHash) {
    pinHash = await hashBarberPin(barberId, DEFAULT_PIN);
    await upsertBarberPinHash(barberId, pinHash);
  }

  const isCurrentValid = await verifyBarberPin({
    barberId,
    pin: currentPin,
    expectedHash: pinHash,
  });
  if (!isCurrentValid) {
    return NextResponse.json({ error: "PIN actual incorrecto." }, { status: 401 });
  }

  const newHash = await hashBarberPin(barberId, newPin);
  await upsertBarberPinHash(barberId, newHash);

  return NextResponse.json({ ok: true });
}
