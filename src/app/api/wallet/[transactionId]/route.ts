import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-guards";
import {
  deleteWalletTransaction,
  getGroupWalletSummary,
} from "@/lib/services/wallet";
import { publishTripEvent } from "@/lib/realtime";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ transactionId: string }> }
) {
  try {
    const { transactionId } = await context.params;
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireSuperAdmin(tripId, request);

    await deleteWalletTransaction(ctx, transactionId);

    publishTripEvent({
      type: "wallet_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
    });

    const summary = await getGroupWalletSummary(ctx.trip.id);
    return NextResponse.json(summary);
  } catch (err) {
    return handleApiError(err);
  }
}
