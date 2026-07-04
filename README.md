# 111 Barberia (Next.js + Cloudflare + D1)

Web profesional de barberia con:
- reservas reales por barbero,
- calendario diario para administracion,
- notebook privado por barbero (PIN + registros + analiticas),
- persistencia en D1 (gratis en Cloudflare),
- deploy en Cloudflare Workers.

## Stack
- Next.js (App Router)
- OpenNext Cloudflare adapter
- Cloudflare D1 (SQLite serverless)

## 1) Instalar y ejecutar en local

```bash
npm install
npm run dev
```

Web publica: `http://localhost:3000`
Panel admin: `http://localhost:3000/admin`
Notebook barberos: `http://localhost:3000/notebook`

Clave admin local (por defecto): `changeme` (definida en `.dev.vars`)

## 2) Crear base de datos D1 (gratis)

1. Crea la DB:

```bash
npx wrangler d1 create barber111
```

2. Copia el `database_id` que devuelve Wrangler.
3. Reemplaza en `wrangler.jsonc` el valor de `database_id`.
4. Aplica migraciones:

```bash
npx wrangler d1 migrations apply barber111 --local
npx wrangler d1 migrations apply barber111 --remote
```

> Las migraciones iniciales crean tablas e insertan barberos/servicios de arranque.
> Incluye tambien tablas para horario semanal y festivos (`business_hours`, `holidays`).
> Incluye notebook y PIN de barberos (`barber_security_codes`, `notebook_entries`).
> Incluye servicios extra (`extra_services`) para el registro interno (ej. Cera).

## 3) Configurar secretos para produccion

```bash
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put ADMIN_COOKIE_SECRET
npx wrangler secret put BARBER_COOKIE_SECRET
npx wrangler secret put INSTAGRAM_ACCESS_TOKEN
# opcional si usas endpoint con user id explicito
npx wrangler secret put INSTAGRAM_USER_ID
```

## 4) Previsualizar runtime de Cloudflare

```bash
npm run preview
```

## 5) Deploy

```bash
npm run deploy
```

## Flujo funcional

- Cliente:
  - selecciona barbero + servicio + fecha,
  - ve huecos reales disponibles,
  - confirma reserva.
- Sistema:
  - evita solapes de horario en DB,
  - guarda datos de cliente y servicio,
  - devuelve enlace para anadir cita a Google Calendar.
- Admin (`/admin`):
  - login por clave,
  - calendario mensual + vista diaria agrupada por barbero,
  - cambiar estado: `pending`, `confirmed`, `cancelled`.
  - pestaña notebook con registros diarios, resumenes y reset de PIN por barbero.
  - vista notebook por día/semana/mes.
  - pestaña de configuración para editar:
    - barberos,
    - servicios (duración/precio),
    - servicios extra para el registro interno,
    - horario semanal,
    - festivos/excepciones.
  - exportar agenda diaria en `.ics`.
  - generar URL de sincronización para Google Calendar (suscripción por URL).
- Barbero (`/notebook`):
  - login por nombre + PIN de 4 dígitos (sesión 24h),
  - registro de servicio realizado (manual o desde sugerencias de reserva),
  - método de pago + propina + notas,
  - analítica por día/semana/mes y por horas,
  - cambio de PIN.

## Notas

- Horario actual: lunes-sabado, 10:00-20:00 (`Europe/Madrid`).
- Los datos de contacto/ubicacion en home son placeholders. Ajustalos antes de publicar.
- Galeria:
  - por defecto en modo mixto (`NEXT_PUBLIC_GALLERY_MODE=mixed`): Instagram + imagenes locales.
  - soporta `local` o `instagram` como alternativa.
  - si no hay token valido de Instagram, se muestran solo imagenes locales.
