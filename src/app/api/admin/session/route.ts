import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  return NextResponse.json({ ok: true });
}
