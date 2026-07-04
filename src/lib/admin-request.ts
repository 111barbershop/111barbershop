import { ADMIN_COOKIE_NAME, isAdminCookieValid } from "@/lib/admin-auth";

export async function isAdminRequest(request: Request): Promise<boolean> {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const rawValue = cookieHeader
    .split(";")
    .map((chunk) => chunk.trim())
    .find((chunk) => chunk.startsWith(`${ADMIN_COOKIE_NAME}=`))
    ?.split("=")[1];

  const cookieValue = rawValue ? decodeURIComponent(rawValue) : undefined;
  return isAdminCookieValid(cookieValue);
}
