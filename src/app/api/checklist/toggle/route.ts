import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { toggleCompletionSchema } from "@/lib/validators";
import { toggleChecklistCompletionForMember } from "@/lib/services/checklist";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishTripEvent } from "@/lib/realtime";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = toggleCompletionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid toggle request" },
        { status: 400 }
      );
    }

    const ctx = await requireTripAccess(parsed.data.tripId, request);
    const rateKey = ctx.member?.id ?? "admin";
    const rate = checkRateLimit(`toggle:${rateKey}`, 120, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded for checklist updates" },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const result = await toggleChecklistCompletionForMember(ctx, {
      itemId: parsed.data.itemId,
      requestedMemberId: parsed.data.memberId,
      isCompleted: parsed.data.isCompleted,
    });

    publishTripEvent({
      type: "checklist_toggled",
      tripId: ctx.trip.id,
      actorName: result.member.displayName,
      timestamp: new Date().toISOString(),
      payload: {
        itemId: result.item.id,
        itemName: result.item.name,
        categoryId: result.item.categoryId,
        categoryName: result.item.category.name,
        memberId: result.member.id,
        isCompleted: result.completion.isCompleted,
      },
    });

    return NextResponse.json({
      completion: result.completion,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
