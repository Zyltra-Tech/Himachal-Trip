import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { updateChecklistItemSchema } from "@/lib/validators";
import {
  deleteChecklistItemForTrip,
  updateChecklistItemForTrip,
} from "@/lib/services/checklist";
import { publishTripEvent } from "@/lib/realtime";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await context.params;
    const body = await request.json();
    const parsed = updateChecklistItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid product update" },
        { status: 400 }
      );
    }

    const ctx = await requireTripAccess(parsed.data.tripId);
    const item = await updateChecklistItemForTrip(ctx, itemId, parsed.data);

    publishTripEvent({
      type: "item_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { itemId: item.id },
    });

    return NextResponse.json({ item });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await context.params;
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId);

    const deleted = await deleteChecklistItemForTrip(ctx, itemId);

    publishTripEvent({
      type: "item_deleted",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { itemId: deleted.id },
    });

    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
