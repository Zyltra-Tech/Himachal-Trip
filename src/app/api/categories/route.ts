import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { categorySchema } from "@/lib/validators";
import { createCategoryForTrip } from "@/lib/services/checklist";
import { publishTripEvent } from "@/lib/realtime";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId);

    const categories = await prisma.category.findMany({
      where: { tripId: ctx.trip.id },
      include: {
        items: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({ categories });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid category payload" },
        { status: 400 }
      );
    }

    const ctx = await requireTripAccess(parsed.data.tripId);
    const category = await createCategoryForTrip(ctx, parsed.data);

    publishTripEvent({
      type: "category_created",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { categoryId: category.id, name: category.name },
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
