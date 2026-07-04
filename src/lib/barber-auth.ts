import { getCloudflareContext } from "@opennextjs/cloudflare";

export const BARBER_COOKIE_NAME = "barber_session";
const ONE_DAY_SECONDS = 60 * 60 * 24;

function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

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

async function getBarberAuthSecret(): Promise<string> {
  const { env } = await getCloudflareContext({ async: true });
  if (typeof env.BARBER_COOKIE_SECRET === "string" && env.BARBER_COOKIE_SECRET.length > 0) {
    return env.BARBER_COOKIE_SECRET;
  }
  if (typeof env.ADMIN_COOKIE_SECRET === "string" && env.ADMIN_COOKIE_SECRET.length > 0) {
    return env.ADMIN_COOKIE_SECRET;
  }
  return "barber-cookie-secret-change-me";
}

export async function hashBarberPin(barberId: string, pin: string): Promise<string> {
  if (!isValidPin(pin)) {
    throw new Error("PIN inválido. Debe tener 4 dígitos.");
  }
  const secret = await getBarberAuthSecret();
  return hmacSha256(secret, `barber-pin:${barberId}:${pin}`);
}

export async function buildBarberSessionCookieValue(barberId: string): Promise<string> {
  const secret = await getBarberAuthSecret();
  const expiresAt = Math.floor(Date.now() / 1000) + ONE_DAY_SECONDS;
  const base = `${barberId}.${expiresAt}`;
  const signature = await hmacSha256(secret, `barber-session:${base}`);
  return `${base}.${signature}`;
}

export async function parseBarberSessionCookieValue(value: string | undefined): Promise<string | null> {
  if (!value) {
    return null;
  }

  const [barberId, expiresAtRaw, signature] = value.split(".");
  if (!barberId || !expiresAtRaw || !signature) {
    return null;
  }

  const expiresAt = Number(expiresAtRaw);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return null;
  }

  const secret = await getBarberAuthSecret();
  const expected = await hmacSha256(secret, `barber-session:${barberId}.${expiresAt}`);
  if (expected !== signature) {
    return null;
  }

  return barberId;
}

export async function verifyBarberPin(params: {
  barberId: string;
  pin: string;
  expectedHash: string;
}): Promise<boolean> {
  if (!isValidPin(params.pin)) {
    return false;
  }
  const actual = await hashBarberPin(params.barberId, params.pin);
  return actual === params.expectedHash;
}

export function validateNewPin(pin: string): { ok: boolean; error?: string } {
  if (!isValidPin(pin)) {
    return { ok: false, error: "El PIN debe tener exactamente 4 dígitos." };
  }
  return { ok: true };
}
