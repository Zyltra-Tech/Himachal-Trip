import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  requireSuperAdmin,
  resolveActiveTrip,
} from "@/lib/auth-guards";
import { toggleInstallmentSchema } from "@/lib/validators";
import {
  getPackageTrackerSummary,
  updatePackageInstallmentStatus,
} from "@/lib/services/package-installments";
import { publishTripEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const trip = await resolveActiveTrip(tripId);
    const summary = await getPackageTrackerSummary(trip.id);
    return NextResponse.json(summary);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = toggleInstallmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid installment payload" },
        { status: 400 }
      );
    }

    const ctx = await requireSuperAdmin(parsed.data.tripId, request);
    const updated = await updatePackageInstallmentStatus(ctx, {
      installmentId: parsed.data.installmentId,
      isPaid: parsed.data.isPaid,
    });

    publishTripEvent({
      type: "package_updated",
      tripId: ctx.trip.id,
      actorName: ctx.actorName,
      timestamp: new Date().toISOString(),
      payload: {
        installmentId: updated.id,
        stepNumber: updated.stepNumber,
        isPaid: updated.isPaid,
      },
    });

    const summary = await getPackageTrackerSummary(ctx.trip.id);
    return NextResponse.json(summary);
  } catch (err) {
    return handleApiError(err);
  }
}
