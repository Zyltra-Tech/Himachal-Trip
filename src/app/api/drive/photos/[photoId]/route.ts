import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { deleteTripPhoto } from "@/lib/services/google-drive";
import { publishTripEvent } from "@/lib/realtime";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  try {
    const { photoId } = await context.params;
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId, request);

    const deleted = await deleteTripPhoto(ctx, photoId);

    publishTripEvent({
      type: "photo_deleted",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { photoId: deleted.id },
    });

    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
