import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-guards";
import { revokeMemberAccessLink } from "@/lib/services/members";
import {
  publishMemberSessionRevoked,
  publishTripEvent,
} from "@/lib/realtime";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    const { memberId } = await context.params;
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireSuperAdmin(tripId);

    const member = await revokeMemberAccessLink(ctx, memberId);

    publishMemberSessionRevoked({
      tripId: ctx.trip.id,
      memberId: member.id,
      reason: "revoked",
      timestamp: new Date().toISOString(),
    });

    publishTripEvent({
      type: "member_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { memberId: member.id },
    });

    return NextResponse.json({
      member: {
        id: member.id,
        displayName: member.displayName,
        hasActiveToken: false,
        tokenRevokedAt: member.tokenRevokedAt,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
