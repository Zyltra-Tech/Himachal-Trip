import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-guards";
import { resetAllTripExpenses } from "@/lib/services/expenses";
import { publishTripEvent } from "@/lib/realtime";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tripId = typeof body?.tripId === "string" ? body.tripId : undefined;
    const ctx = await requireSuperAdmin(tripId, request);

    const result = await resetAllTripExpenses(ctx);

    publishTripEvent({
      type: "expense_reset",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      reset: true,
      ...result,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
