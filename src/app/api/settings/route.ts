import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  handleApiError,
  requireSuperAdmin,
  requireTripAccess,
} from "@/lib/auth-guards";
import { updateAppSettingsSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireTripAccess();
    const settings = await prisma.appSettings.upsert({
      where: { key: "global" },
      update: {},
      create: { key: "global" },
    });
    return NextResponse.json({ settings });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireSuperAdmin();
    const body = await request.json();
    const parsed = updateAppSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings payload" },
        { status: 400 }
      );
    }

    const settings = await prisma.$transaction(async (tx) => {
      const updated = await tx.appSettings.upsert({
        where: { key: "global" },
        update: parsed.data,
        create: { key: "global", ...parsed.data },
      });

      await tx.activityLog.create({
        data: {
          tripId: ctx.trip.id,
          actorMemberId: ctx.member?.id ?? null,
          actorName: ctx.actorName,
          action: "SETTINGS_UPDATED",
          description: `${ctx.actorName} updated application settings`,
        },
      });

      return updated;
    });

    return NextResponse.json({ settings });
  } catch (err) {
    return handleApiError(err);
  }
}
