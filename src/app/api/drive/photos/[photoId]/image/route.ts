import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { fetchDrivePhotoStream } from "@/lib/services/google-drive";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  try {
    const { photoId } = await context.params;
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId, request);

    const file = await fetchDrivePhotoStream(ctx.trip.id, photoId);

    return new NextResponse(file.body, {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Cache-Control": "private, max-age=3600",
        "Content-Disposition": `inline; filename="${encodeURIComponent(
          file.fileName
        )}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
