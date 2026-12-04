import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { settleExpenseSchema } from "@/lib/validators";
import { settleTripDebt } from "@/lib/services/expenses";
import { publishTripEvent } from "@/lib/realtime";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = settleExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settlement payload" },
        { status: 400 }
      );
    }

    const ctx = await requireTripAccess(parsed.data.tripId, request);
    const settlement = await settleTripDebt(ctx, parsed.data);

    publishTripEvent({
      type: "expense_settled",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { settlementId: settlement.id },
    });

    return NextResponse.json({ settlement }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
