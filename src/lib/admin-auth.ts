import { getCloudflareContext } from "@opennextjs/cloudflare";

export const ADMIN_COOKIE_NAME = "admin_session";

async function hmacSha256(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

async function getAuthConfig(): Promise<{ adminPassword: string | null; cookieSecret: string }> {
  const { env } = await getCloudflareContext({ async: true });
  const adminPassword = typeof env.ADMIN_PASSWORD === "string" ? env.ADMIN_PASSWORD : null;
  const cookieSecret =
    typeof env.ADMIN_COOKIE_SECRET === "string" && env.ADMIN_COOKIE_SECRET.length > 0
      ? env.ADMIN_COOKIE_SECRET
      : "change-this-cookie-secret";

  return {
    adminPassword,
    cookieSecret,
  };
}

async function buildExpectedCookieValue(adminPassword: string, cookieSecret: string): Promise<string> {
  return hmacSha256(cookieSecret, `111-admin:${adminPassword}`);
}

export async function validateAdminPassword(password: string): Promise<{ ok: boolean; cookieValue?: string }> {
  const { adminPassword, cookieSecret } = await getAuthConfig();
  if (!adminPassword) {
    throw new Error("Missing ADMIN_PASSWORD binding or secret in Cloudflare.");
  }

  if (password !== adminPassword) {
    return { ok: false };
  }

  const cookieValue = await buildExpectedCookieValue(adminPassword, cookieSecret);
  return { ok: true, cookieValue };
}

export async function isAdminCookieValid(cookieValue: string | undefined): Promise<boolean> {
  if (!cookieValue) {
    return false;
  }

  const { adminPassword, cookieSecret } = await getAuthConfig();
  if (!adminPassword) {
    return false;
  }

  const expected = await buildExpectedCookieValue(adminPassword, cookieSecret);
  return cookieValue === expected;
}

export async function getCalendarSyncToken(): Promise<string> {
  const { adminPassword, cookieSecret } = await getAuthConfig();
  const seed = adminPassword ?? "111-barbershop";
  return hmacSha256(cookieSecret, `111-feed:${seed}`);
}
