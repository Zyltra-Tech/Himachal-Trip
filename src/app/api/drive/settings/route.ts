import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-guards";
import { driveSettingsSchema } from "@/lib/validators";
import {
  disconnectGoogleDrive,
  getTripPhotosWorkspaceData,
  updateDriveSettings,
} from "@/lib/services/google-drive";
import { publishTripEvent } from "@/lib/realtime";

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = driveSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid Drive settings" },
        { status: 400 }
      );
    }

    const ctx = await requireSuperAdmin(parsed.data.tripId, request);
    await updateDriveSettings(ctx, parsed.data);

    publishTripEvent({
      type: "drive_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
    });

    const data = await getTripPhotosWorkspaceData(ctx.trip.id);
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireSuperAdmin(tripId, request);

    await disconnectGoogleDrive(ctx);

    publishTripEvent({
      type: "drive_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: { connected: false },
    });

    return NextResponse.json({ disconnected: true });
  } catch (err) {
    return handleApiError(err);
  }
}
