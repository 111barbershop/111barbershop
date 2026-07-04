import { NextResponse } from "next/server";
import { listBarbers, listServices } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const [barbers, services] = await Promise.all([listBarbers(), listServices()]);

  return NextResponse.json(
    {
      barbers,
      services,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
