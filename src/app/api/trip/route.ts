import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  handleApiError,
  requireSuperAdmin,
  requireTripAccess,
} from "@/lib/auth-guards";
import { updateTripSettingsSchema } from "@/lib/validators";
import { publishTripEvent } from "@/lib/realtime";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId);
    return NextResponse.json({
      trip: ctx.trip,
      isSuperAdmin: ctx.isSuperAdmin,
      member: ctx.member
        ? {
            id: ctx.member.id,
            name: ctx.member.displayName,
            role: ctx.member.role,
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const tripId = typeof body?.tripId === "string" ? body.tripId : undefined;
    const ctx = await requireSuperAdmin(tripId);

    const parsed = updateTripSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid trip settings" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updated = await prisma.$transaction(async (tx) => {
      const trip = await tx.trip.update({
        where: { id: ctx.trip.id },
        data: {
          name: data.name ?? ctx.trip.name,
          subtitle:
            data.subtitle !== undefined
              ? data.subtitle || null
              : ctx.trip.subtitle,
          description:
            data.description !== undefined
              ? data.description || null
              : ctx.trip.description,
          startDate:
            data.startDate !== undefined
              ? data.startDate
                ? new Date(data.startDate)
                : null
              : ctx.trip.startDate,
          endDate:
            data.endDate !== undefined
              ? data.endDate
                ? new Date(data.endDate)
                : null
              : ctx.trip.endDate,
          allowMemberCategoryCreate:
            data.allowMemberCategoryCreate ??
            ctx.trip.allowMemberCategoryCreate,
          allowMemberItemCreate:
            data.allowMemberItemCreate ?? ctx.trip.allowMemberItemCreate,
          allowMemberItemEdit:
            data.allowMemberItemEdit ?? ctx.trip.allowMemberItemEdit,
          allowMemberItemDelete:
            data.allowMemberItemDelete ?? ctx.trip.allowMemberItemDelete,
        },
      });

      await tx.activityLog.create({
        data: {
          tripId: ctx.trip.id,
          actorMemberId: ctx.member?.id ?? null,
          actorName: ctx.actorName,
          action: "TRIP_UPDATED",
          description: `${ctx.actorName} updated trip details and permissions`,
        },
      });

      return trip;
    });

    publishTripEvent({
      type: "trip_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({ trip: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
