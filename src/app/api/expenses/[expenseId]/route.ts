import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { deleteTripExpense } from "@/lib/services/expenses";
import { publishTripEvent } from "@/lib/realtime";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ expenseId: string }> }
) {
  try {
    const { expenseId } = await context.params;
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId, request);

    const deleted = await deleteTripExpense(ctx, expenseId);

    publishTripEvent({
      type: "expense_deleted",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { expenseId: deleted.id },
    });

    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
