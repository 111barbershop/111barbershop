declare global {
  interface CloudflareEnv {
    DB?: D1Database;
    ADMIN_PASSWORD?: string;
    ADMIN_COOKIE_SECRET?: string;
    BARBER_COOKIE_SECRET?: string;
  }
}

export {};
