import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { getTripChecklistBoard } from "@/lib/services/checklist";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId, request);
    const board = await getTripChecklistBoard(ctx.trip.id);

    return NextResponse.json({
      trip: {
        id: ctx.trip.id,
        name: ctx.trip.name,
        subtitle: ctx.trip.subtitle,
        allowMemberCategoryCreate: ctx.trip.allowMemberCategoryCreate,
        allowMemberItemCreate: ctx.trip.allowMemberItemCreate,
        allowMemberItemEdit: ctx.trip.allowMemberItemEdit,
        allowMemberItemDelete: ctx.trip.allowMemberItemDelete,
      },
      isSuperAdmin: ctx.isSuperAdmin,
      currentMember: ctx.member
        ? {
            id: ctx.member.id,
            name: ctx.member.displayName,
            role: ctx.member.role,
          }
        : null,
      ...board,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
