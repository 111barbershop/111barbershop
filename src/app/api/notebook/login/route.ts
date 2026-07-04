import { NextResponse } from "next/server";
import { BARBER_COOKIE_NAME, buildBarberSessionCookieValue, hashBarberPin, verifyBarberPin } from "@/lib/barber-auth";
import { getBarberById, getBarberPinHash, upsertBarberPinHash } from "@/lib/db";

export const dynamic = "force-dynamic";

type LoginPayload = {
  barberId?: string;
  pin?: string;
};

const DEFAULT_PIN = "1111";

export async function POST(request: Request) {
  const payload = (await request.json()) as LoginPayload;
  const barberId = payload.barberId?.trim() ?? "";
  const pin = payload.pin?.trim() ?? "";

  if (!barberId || !pin) {
    return NextResponse.json({ error: "Selecciona barbero e introduce PIN." }, { status: 400 });
  }

  const barber = await getBarberById(barberId);
  if (!barber) {
    return NextResponse.json({ error: "Barbero no encontrado." }, { status: 404 });
  }

  let pinHash = await getBarberPinHash(barberId);
  if (!pinHash) {
    const defaultHash = await hashBarberPin(barberId, DEFAULT_PIN);
    await upsertBarberPinHash(barberId, defaultHash);
    pinHash = defaultHash;
  }

  const isValid = await verifyBarberPin({
    barberId,
    pin,
    expectedHash: pinHash,
  });
  if (!isValid) {
    return NextResponse.json({ error: "PIN incorrecto." }, { status: 401 });
  }

  const cookieValue = await buildBarberSessionCookieValue(barberId);
  const response = NextResponse.json({
    ok: true,
    barber,
  });

  const isHttps = new URL(request.url).protocol === "https:";
  response.cookies.set({
    name: BARBER_COOKIE_NAME,
    value: cookieValue,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24,
  });

  return response;
}
