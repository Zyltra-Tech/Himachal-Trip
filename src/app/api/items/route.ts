import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { checklistItemSchema } from "@/lib/validators";
import { createChecklistItemForTrip } from "@/lib/services/checklist";
import { publishTripEvent } from "@/lib/realtime";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = checklistItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid product payload" },
        { status: 400 }
      );
    }

    const ctx = await requireTripAccess(parsed.data.tripId);
    const item = await createChecklistItemForTrip(ctx, parsed.data);

    publishTripEvent({
      type: "item_created",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { itemId: item.id, categoryId: item.categoryId, name: item.name },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
