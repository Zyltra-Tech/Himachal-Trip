import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-guards";
import { updateMemberSchema } from "@/lib/validators";
import { updateTripMember } from "@/lib/services/members";
import {
  publishMemberSessionRevoked,
  publishTripEvent,
} from "@/lib/realtime";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ memberId: string }> }
) {
  try {
    const { memberId } = await context.params;
    const body = await request.json();
    const tripId = typeof body?.tripId === "string" ? body.tripId : undefined;
    const ctx = await requireSuperAdmin(tripId);

    const parsed = updateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid member update" },
        { status: 400 }
      );
    }

    const updated = await updateTripMember(ctx, memberId, parsed.data);

    if (updated.status === "REMOVED" || updated.status === "DEACTIVATED") {
      publishMemberSessionRevoked({
        tripId: ctx.trip.id,
        memberId: updated.id,
        reason: "removed",
        timestamp: new Date().toISOString(),
      });
    }

    publishTripEvent({
      type: "member_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { memberId: updated.id, status: updated.status },
    });

    return NextResponse.json({
      member: {
        id: updated.id,
        name: updated.displayName,
        role: updated.role,
        status: updated.status,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
