import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const limitParam = Number(request.nextUrl.searchParams.get("limit") || 50);
    const actionFilter = request.nextUrl.searchParams.get("action") || undefined;
    const limit = Math.min(Math.max(1, limitParam), 100);

    const ctx = await requireTripAccess(tripId);

    const activities = await prisma.activityLog.findMany({
      where: {
        tripId: ctx.trip.id,
        ...(actionFilter ? { action: actionFilter } : {}),
      },
      select: {
        id: true,
        actorName: true,
        action: true,
        description: true,
        categoryName: true,
        itemName: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ activities });
  } catch (err) {
    return handleApiError(err);
  }
}
