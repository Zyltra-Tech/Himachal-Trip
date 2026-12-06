import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-guards";
import { getGroupWalletSummary, resetGroupWallet } from "@/lib/services/wallet";
import { publishTripEvent } from "@/lib/realtime";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tripId =
      typeof body?.tripId === "string" && body.tripId.trim()
        ? body.tripId.trim()
        : undefined;

    const ctx = await requireSuperAdmin(tripId, request);
    const result = await resetGroupWallet(ctx);

    publishTripEvent({
      type: "wallet_reset",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
    });

    const summary = await getGroupWalletSummary(ctx.trip.id);
    return NextResponse.json({
      reset: true,
      deletedCount: result.deletedCount,
      wallet: summary,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
