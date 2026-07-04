import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, validateAdminPassword } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

type LoginPayload = {
  password?: string;
};

export async function POST(request: Request) {
  const payload = (await request.json()) as LoginPayload;
  const password = payload.password?.trim() ?? "";

  if (!password) {
    return NextResponse.json({ error: "Debes introducir la clave de administrador." }, { status: 400 });
  }

  const result = await validateAdminPassword(password);
  if (!result.ok || !result.cookieValue) {
    return NextResponse.json({ error: "Clave incorrecta." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  const isHttps = new URL(request.url).protocol === "https:";
  response.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: result.cookieValue,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 12,
  });

  return response;
}
