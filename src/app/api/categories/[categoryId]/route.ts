import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { categorySchema } from "@/lib/validators";
import {
  deleteCategoryForTrip,
  updateCategoryForTrip,
} from "@/lib/services/checklist";
import { publishTripEvent } from "@/lib/realtime";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ categoryId: string }> }
) {
  try {
    const { categoryId } = await context.params;
    const body = await request.json();
    const parsed = categorySchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid category update" },
        { status: 400 }
      );
    }

    const ctx = await requireTripAccess(parsed.data.tripId);
    const category = await updateCategoryForTrip(ctx, categoryId, parsed.data);

    publishTripEvent({
      type: "category_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { categoryId: category.id },
    });

    return NextResponse.json({ category });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ categoryId: string }> }
) {
  try {
    const { categoryId } = await context.params;
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId);

    const deleted = await deleteCategoryForTrip(ctx, categoryId);

    publishTripEvent({
      type: "category_deleted",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { categoryId: deleted.id },
    });

    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    return handleApiError(err);
  }
}
