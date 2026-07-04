import { BARBER_COOKIE_NAME, parseBarberSessionCookieValue } from "@/lib/barber-auth";

function readCookieValue(cookieHeader: string, cookieName: string): string | undefined {
  return cookieHeader
    .split(";")
    .map((chunk) => chunk.trim())
    .find((chunk) => chunk.startsWith(`${cookieName}=`))
    ?.split("=")[1];
}

export async function getBarberIdFromRequest(request: Request): Promise<string | null> {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const rawValue = readCookieValue(cookieHeader, BARBER_COOKIE_NAME);
  const cookieValue = rawValue ? decodeURIComponent(rawValue) : undefined;
  return parseBarberSessionCookieValue(cookieValue);
}
