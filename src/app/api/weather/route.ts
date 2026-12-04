import { NextResponse } from "next/server";
import { getLiveDestinationWeather } from "@/lib/weather";

export const dynamic = "force-dynamic";

export async function GET() {
  const weather = await getLiveDestinationWeather();
  return NextResponse.json(
    {
      weather,
      updatedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800",
      },
    }
  );
}
