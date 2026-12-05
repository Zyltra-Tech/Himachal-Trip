import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireTripAccess } from "@/lib/auth-guards";
import { photoUploadMetaSchema } from "@/lib/validators";
import {
  getTripPhotosWorkspaceData,
  uploadTripPhotoToDrive,
} from "@/lib/services/google-drive";
import { checkRateLimit } from "@/lib/rate-limit";
import { publishTripEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tripId = request.nextUrl.searchParams.get("tripId");
    const ctx = await requireTripAccess(tripId, request);
    const data = await getTripPhotosWorkspaceData(ctx.trip.id);

    return NextResponse.json({
      ...data,
      isSuperAdmin: ctx.isSuperAdmin,
      currentMember: ctx.member
        ? { id: ctx.member.id, name: ctx.member.displayName }
        : null,
      actorName: ctx.actorName,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select an image file to upload" },
        { status: 400 }
      );
    }

    const rawTripId = formData.get("tripId");
    const rawTag = formData.get("destinationTag");
    const rawCaption = formData.get("caption");

    const parsedMeta = photoUploadMetaSchema.safeParse({
      tripId:
        typeof rawTripId === "string" && rawTripId.trim()
          ? rawTripId.trim()
          : undefined,
      destinationTag:
        typeof rawTag === "string" && rawTag.trim()
          ? rawTag.trim()
          : "General",
      caption: typeof rawCaption === "string" ? rawCaption : "",
    });

    if (!parsedMeta.success) {
      return NextResponse.json(
        { error: parsedMeta.error.issues[0]?.message || "Invalid photo info" },
        { status: 400 }
      );
    }

    const ctx = await requireTripAccess(parsedMeta.data.tripId, request);
    const rate = checkRateLimit(
      `photo-upload:${ctx.member?.id ?? "admin"}`,
      60,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many uploads right now. Please wait a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadTripPhotoToDrive(ctx, {
      buffer,
      originalFileName: file.name || `photo_${Date.now()}.jpg`,
      mimeType: file.type || "image/jpeg",
      destinationTag: parsedMeta.data.destinationTag,
      caption: parsedMeta.data.caption,
    });

    publishTripEvent({
      type: "photo_uploaded",
      tripId: ctx.trip.id,
      actorName: result.memberFolderName,
      timestamp: new Date().toISOString(),
      payload: {
        photoId: result.photo.id,
        fileName: result.photo.fileName,
        destinationTag: result.photo.destinationTag,
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
