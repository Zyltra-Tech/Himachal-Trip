import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Ultra-lightweight keep-alive endpoint (no database query) for external cron
 * pings to keep Render free instances warm.
 */
export async function GET() {
  return NextResponse.json(
    { ok: true, ts: Date.now() },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
