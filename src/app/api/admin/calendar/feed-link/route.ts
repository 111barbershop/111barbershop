import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-request";
import { getCalendarSyncToken } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const isAdmin = await isAdminRequest(request);
  if (!isAdmin) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const url = new URL(request.url);
  const token = await getCalendarSyncToken();
  const feedPath = `/api/calendar/feed?token=${encodeURIComponent(token)}`;
  const feedUrl = `${url.origin}${feedPath}`;

  return NextResponse.json({
    feedUrl,
    webcalUrl: feedUrl.replace(/^https?:/i, "webcal:"),
  });
}
