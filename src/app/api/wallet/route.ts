import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  requireSuperAdmin,
  requireTripAccess,
} from "@/lib/auth-guards";
import { walletActionSchema } from "@/lib/validators";
import {
  deductGroupWallet,
  getGroupWalletSummary,
  topUpGroupWallet,
} from "@/lib/services/wallet";
import { publishTripEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId, request);
    const summary = await getGroupWalletSummary(ctx.trip.id);

    return NextResponse.json({
      ...summary,
      isSuperAdmin: ctx.isSuperAdmin,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = walletActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid wallet entry" },
        { status: 400 }
      );
    }

    const ctx = await requireSuperAdmin(parsed.data.tripId, request);

    const entry =
      parsed.data.action === "TOP_UP"
        ? await topUpGroupWallet(ctx, parsed.data)
        : await deductGroupWallet(ctx, parsed.data);

    publishTripEvent({
      type: "wallet_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: {
        transactionId: entry.id,
        txType: entry.type,
        amountPaise: entry.amountPaise,
      },
    });

    const summary = await getGroupWalletSummary(ctx.trip.id);
    return NextResponse.json(summary, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
