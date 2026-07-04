import { NextResponse } from "next/server";
import { getBarberById } from "@/lib/db";
import { getBarberIdFromRequest } from "@/lib/barber-request";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const barberId = await getBarberIdFromRequest(request);
  if (!barberId) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const barber = await getBarberById(barberId);
  if (!barber) {
    return NextResponse.json({ error: "Barbero no disponible." }, { status: 401 });
  }

  return NextResponse.json({ barber });
}
