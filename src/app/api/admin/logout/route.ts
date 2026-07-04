import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
	const response = NextResponse.json({ ok: true });
	const isHttps = new URL(request.url).protocol === "https:";
	response.cookies.set({
		name: ADMIN_COOKIE_NAME,
		value: "",
		httpOnly: true,
		sameSite: "lax",
		secure: isHttps,
		path: "/",
		maxAge: 0,
	});

  return response;
}
