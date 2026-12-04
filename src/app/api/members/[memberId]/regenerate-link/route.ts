import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-guards";
import { regenerateMemberAccessLink } from "@/lib/services/members";
import { checkRateLimit } from "@/lib/rate-limit";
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

    const rate = checkRateLimit(`regen-link:${ctx.trip.id}`, 40, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many link regeneration requests. Please wait." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const origin =
      process.env.APP_URL ||
      request.nextUrl.origin;

    const result = await regenerateMemberAccessLink(ctx, memberId, origin);

    publishMemberSessionRevoked({
      tripId: ctx.trip.id,
      memberId: result.member.id,
      reason: "regenerated",
      timestamp: new Date().toISOString(),
    });

    publishTripEvent({
      type: "member_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { memberId: result.member.id },
    });

    return NextResponse.json({
      member: {
        id: result.member.id,
        displayName: result.member.displayName,
        status: result.member.status,
        hasActiveToken: Boolean(result.member.accessTokenHash),
        tokenIssuedAt: result.member.tokenIssuedAt,
      },
      accessUrl: result.accessUrl,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
