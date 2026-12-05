import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { AccessContext, AuthorizationError } from "@/lib/auth-guards";

export const DEFAULT_DRIVE_ROOT_FOLDER = "Himachal trip images";
export const DRIVE_OAUTH_STATE_COOKIE = "himachal_drive_oauth_state";
export const DRIVE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/userinfo.email",
];
export const MAX_PHOTO_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB per photo
export const ALLOWED_PHOTO_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

export interface DriveStatusDTO {
  oauthConfigured: boolean;
  connected: boolean;
  connectedEmail: string | null;
  rootFolderId: string | null;
  rootFolderName: string;
  rootFolderUrl: string | null;
  isPublicAccess: boolean;
  allowMemberUploads: boolean;
}

export interface DriveMemberFolderDTO {
  id: string;
  folderName: string;
  driveFolderId: string;
  driveFolderUrl: string | null;
  photoCount: number;
}

export interface TripPhotoDTO {
  id: string;
  uploaderName: string;
  uploadedByMemberId: string | null;
  destinationTag: string;
  caption: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  driveFileId: string;
  driveFolderId: string;
  driveWebViewUrl: string;
  imageUrl: string;
  createdAt: string;
}

export interface TripPhotosWorkspaceData {
  tripId: string;
  drive: DriveStatusDTO;
  folders: DriveMemberFolderDTO[];
  photos: TripPhotoDTO[];
}

export function getGoogleOAuthConfig(): {
  clientId: string;
  clientSecret: string;
} | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function getDriveEncryptionSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "AUTH_SECRET must be configured before storing Google Drive tokens"
      );
    }
    return "dev-only-fallback-signing-secret-do-not-use-in-prod";
  }
  return secret;
}

export function resolveAppBaseUrl(request: NextRequest): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;

  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return request.nextUrl.origin;
}

export function sanitizeDriveFolderName(rawName: string): string {
  const cleaned = rawName
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 80) || "Traveler";
}

export function sanitizeUploadFileName(
  originalName: string,
  destinationTag: string
): string {
  const cleanedBase = originalName
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, "_")
    .trim();
  const safeBase = cleanedBase || `himachal_photo_${Date.now()}.jpg`;
  const tag = destinationTag.trim();
  if (
    !tag ||
    tag.toLowerCase() === "general" ||
    safeBase.toLowerCase().startsWith(`${tag.toLowerCase()}_`)
  ) {
    return safeBase.slice(0, 140);
  }
  return `${tag.replace(/\s+/g, "-")}_${safeBase}`.slice(0, 140);
}

export function buildGoogleDriveAuthUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: DRIVE_OAUTH_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: input.state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForDriveTokens(input: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresInSeconds: number;
  email: string | null;
}> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: input.code,
      client_id: input.clientId,
      client_secret: input.clientSecret,
      redirect_uri: input.redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const json = await res.json();
  if (!res.ok || !json.access_token) {
    throw new AuthorizationError(
      json.error_description ||
        json.error ||
        "Google OAuth token exchange failed",
      400
    );
  }

  let email: string | null = null;
  try {
    const userRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${json.access_token}` },
      }
    );
    if (userRes.ok) {
      const profile = await userRes.json();
      if (typeof profile.email === "string") {
        email = profile.email;
      }
    }
  } catch {
    // Email lookup is informational only
  }

  return {
    accessToken: String(json.access_token),
    refreshToken:
      typeof json.refresh_token === "string" ? json.refresh_token : null,
    expiresInSeconds: Number(json.expires_in) || 3600,
    email,
  };
}

async function refreshGoogleAccessToken(input: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ accessToken: string; expiresInSeconds: number }> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: input.refreshToken,
      client_id: input.clientId,
      client_secret: input.clientSecret,
      grant_type: "refresh_token",
    }),
  });

  const json = await res.json();
  if (!res.ok || !json.access_token) {
    throw new AuthorizationError(
      "Google Drive authorization expired or revoked. Super Admin should reconnect Google Drive.",
      401
    );
  }

  return {
    accessToken: String(json.access_token),
    expiresInSeconds: Number(json.expires_in) || 3600,
  };
}

export async function getValidDriveAccessToken(tripId: string): Promise<{
  accessToken: string;
  connection: NonNullable<
    Awaited<ReturnType<typeof prisma.driveConnection.findUnique>>
  >;
}> {
  const connection = await prisma.driveConnection.findUnique({
    where: { tripId },
  });
  if (!connection) {
    throw new AuthorizationError(
      "Google Drive is not connected yet. Ask the Super Admin to connect Google Drive.",
      400
    );
  }

  const secret = getDriveEncryptionSecret();
  if (
    connection.encryptedAccessToken &&
    connection.accessTokenExpiresAt &&
    connection.accessTokenExpiresAt.getTime() > Date.now() + 60_000
  ) {
    const cached = decryptSecret(connection.encryptedAccessToken, secret);
    if (cached) {
      return { accessToken: cached, connection };
    }
  }

  const refreshToken = decryptSecret(connection.encryptedRefreshToken, secret);
  if (!refreshToken) {
    throw new AuthorizationError(
      "Stored Google Drive credentials are invalid. Please reconnect Google Drive in Super Admin.",
      401
    );
  }

  const oauth = getGoogleOAuthConfig();
  if (!oauth) {
    throw new AuthorizationError(
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured on the server.",
      500
    );
  }

  const refreshed = await refreshGoogleAccessToken({
    refreshToken,
    clientId: oauth.clientId,
    clientSecret: oauth.clientSecret,
  });

  const expiresAt = new Date(Date.now() + refreshed.expiresInSeconds * 1000);
  const updated = await prisma.driveConnection.update({
    where: { tripId },
    data: {
      encryptedAccessToken: encryptSecret(refreshed.accessToken, secret),
      accessTokenExpiresAt: expiresAt,
    },
  });

  return { accessToken: refreshed.accessToken, connection: updated };
}

async function verifyDriveFolderActive(
  accessToken: string,
  folderId: string
): Promise<{ id: string; name: string; webViewLink: string } | null> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      folderId
    )}?fields=id,name,trashed,webViewLink`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  if (data.trashed || !data.id) return null;
  return {
    id: String(data.id),
    name: String(data.name || DEFAULT_DRIVE_ROOT_FOLDER),
    webViewLink:
      String(data.webViewLink || "") ||
      `https://drive.google.com/drive/folders/${data.id}`,
  };
}

async function createDriveFolder(
  accessToken: string,
  input: { name: string; parentId?: string }
): Promise<{ id: string; name: string; webViewLink: string }> {
  const body: Record<string, unknown> = {
    name: input.name,
    mimeType: "application/vnd.google-apps.folder",
  };
  if (input.parentId) {
    body.parents = [input.parentId];
  }

  const res = await fetch(
    "https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }
  );
  const data = await res.json();
  if (!res.ok || !data.id) {
    throw new AuthorizationError(
      data.error?.message || "Could not create folder in Google Drive",
      502
    );
  }

  return {
    id: String(data.id),
    name: String(data.name || input.name),
    webViewLink:
      String(data.webViewLink || "") ||
      `https://drive.google.com/drive/folders/${data.id}`,
  };
}

export async function setDriveFolderPublicAccess(
  accessToken: string,
  folderId: string,
  isPublic: boolean
): Promise<void> {
  if (isPublic) {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        folderId
      )}/permissions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          role: "reader",
          type: "anyone",
        }),
      }
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new AuthorizationError(
        errData.error?.message ||
          "Could not enable public access on Google Drive folder",
        502
      );
    }
    return;
  }

  // Revoke public "anyone" permission if present
  const listRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      folderId
    )}/permissions?fields=permissions(id,type)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!listRes.ok) return;
  const listData = await listRes.json();
  const permissions: Array<{ id?: string; type?: string }> =
    listData.permissions || [];
  for (const perm of permissions) {
    if (perm.type === "anyone" && perm.id) {
      await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          folderId
        )}/permissions/${encodeURIComponent(perm.id)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
    }
  }
}

export async function ensureRootTripFolder(
  tripId: string,
  accessToken: string,
  preferredName?: string
): Promise<{ id: string; name: string; webViewLink: string }> {
  const connection = await prisma.driveConnection.findUnique({
    where: { tripId },
  });
  if (!connection) {
    throw new AuthorizationError("Google Drive connection not found", 404);
  }

  if (connection.rootFolderId) {
    const existing = await verifyDriveFolderActive(
      accessToken,
      connection.rootFolderId
    );
    if (existing) {
      return existing;
    }
  }

  const folderName = sanitizeDriveFolderName(
    preferredName || connection.rootFolderName || DEFAULT_DRIVE_ROOT_FOLDER
  );
  const created = await createDriveFolder(accessToken, { name: folderName });

  if (connection.isPublicAccess) {
    await setDriveFolderPublicAccess(accessToken, created.id, true);
  }

  await prisma.driveConnection.update({
    where: { tripId },
    data: {
      rootFolderId: created.id,
      rootFolderName: created.name,
      rootFolderUrl: created.webViewLink,
    },
  });

  return created;
}

export async function saveGoogleDriveConnection(input: {
  ctx: AccessContext;
  accessToken: string;
  refreshToken: string | null;
  expiresInSeconds: number;
  connectedEmail: string | null;
}) {
  const { ctx } = input;
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can connect Google Drive",
      403
    );
  }

  const existing = await prisma.driveConnection.findUnique({
    where: { tripId: ctx.trip.id },
  });

  const secret = getDriveEncryptionSecret();
  const encryptedRefreshToken = input.refreshToken
    ? encryptSecret(input.refreshToken, secret)
    : existing?.encryptedRefreshToken;

  if (!encryptedRefreshToken) {
    throw new AuthorizationError(
      "Google did not return a refresh token. Remove app access at myaccount.google.com/permissions and reconnect.",
      400
    );
  }

  const expiresAt = new Date(Date.now() + input.expiresInSeconds * 1000);
  const encryptedAccessToken = encryptSecret(input.accessToken, secret);

  await prisma.driveConnection.upsert({
    where: { tripId: ctx.trip.id },
    create: {
      tripId: ctx.trip.id,
      connectedEmail: input.connectedEmail,
      encryptedRefreshToken,
      encryptedAccessToken,
      accessTokenExpiresAt: expiresAt,
      rootFolderName: DEFAULT_DRIVE_ROOT_FOLDER,
      isPublicAccess: true,
      allowMemberUploads: true,
    },
    update: {
      connectedEmail: input.connectedEmail ?? existing?.connectedEmail ?? null,
      encryptedRefreshToken,
      encryptedAccessToken,
      accessTokenExpiresAt: expiresAt,
    },
  });

  const rootFolder = await ensureRootTripFolder(ctx.trip.id, input.accessToken);

  await prisma.activityLog.create({
    data: {
      tripId: ctx.trip.id,
      actorMemberId: ctx.member?.id ?? null,
      actorName: ctx.actorName,
      action: "DRIVE_CONNECTED",
      description: `${ctx.actorName} connected Google Drive (${
        input.connectedEmail || "Google Account"
      }) with folder "${rootFolder.name}"`,
    },
  });

  return rootFolder;
}

async function ensureMemberDriveFolder(
  ctx: AccessContext,
  accessToken: string,
  rootFolderId: string
): Promise<{ id: string; folderName: string; webViewLink: string }> {
  const folderName = sanitizeDriveFolderName(ctx.actorName);

  const existing = await prisma.driveMemberFolder.findUnique({
    where: {
      tripId_folderName: {
        tripId: ctx.trip.id,
        folderName,
      },
    },
  });

  if (existing) {
    const active = await verifyDriveFolderActive(
      accessToken,
      existing.driveFolderId
    );
    if (active) {
      return {
        id: active.id,
        folderName,
        webViewLink: active.webViewLink,
      };
    }
  }

  const created = await createDriveFolder(accessToken, {
    name: folderName,
    parentId: rootFolderId,
  });

  await prisma.driveMemberFolder.upsert({
    where: {
      tripId_folderName: {
        tripId: ctx.trip.id,
        folderName,
      },
    },
    create: {
      tripId: ctx.trip.id,
      memberId: ctx.member?.id ?? null,
      folderName,
      driveFolderId: created.id,
      driveFolderUrl: created.webViewLink,
    },
    update: {
      memberId: ctx.member?.id ?? undefined,
      driveFolderId: created.id,
      driveFolderUrl: created.webViewLink,
    },
  });

  return {
    id: created.id,
    folderName,
    webViewLink: created.webViewLink,
  };
}

export async function uploadTripPhotoToDrive(
  ctx: AccessContext,
  input: {
    buffer: Buffer;
    originalFileName: string;
    mimeType: string;
    destinationTag: string;
    caption?: string;
  }
) {
  if (!ALLOWED_PHOTO_MIME_TYPES.has(input.mimeType.toLowerCase())) {
    throw new AuthorizationError(
      "Only image files (JPG, PNG, WEBP, HEIC, GIF) are allowed",
      400
    );
  }
  if (input.buffer.byteLength === 0) {
    throw new AuthorizationError("Image file is empty", 400);
  }
  if (input.buffer.byteLength > MAX_PHOTO_UPLOAD_BYTES) {
    throw new AuthorizationError(
      "Image exceeds the 15 MB per-photo upload limit",
      400
    );
  }

  const { accessToken, connection } = await getValidDriveAccessToken(
    ctx.trip.id
  );
  if (!ctx.isSuperAdmin && !connection.allowMemberUploads) {
    throw new AuthorizationError(
      "Member photo uploads are currently paused by the Super Admin",
      403
    );
  }

  const rootFolder = await ensureRootTripFolder(ctx.trip.id, accessToken);
  const memberFolder = await ensureMemberDriveFolder(
    ctx,
    accessToken,
    rootFolder.id
  );

  const uploadFileName = sanitizeUploadFileName(
    input.originalFileName,
    input.destinationTag
  );

  const boundary = `himachal_boundary_${crypto.randomUUID().replace(/-/g, "")}`;
  const descriptionParts = [
    `Captured & uploaded by ${ctx.actorName}`,
    `Destination: ${input.destinationTag}`,
  ];
  if (input.caption?.trim()) {
    descriptionParts.push(`Note: ${input.caption.trim()}`);
  }

  const metadataPart = JSON.stringify({
    name: uploadFileName,
    parents: [memberFolder.id],
    description: descriptionParts.join(" • "),
  });

  const preamble = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n--${boundary}\r\nContent-Type: ${input.mimeType}\r\n\r\n`,
    "utf8"
  );
  const closing = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const multipartBody = Buffer.concat([preamble, input.buffer, closing]);

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,thumbnailLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  const uploaded = await uploadRes.json();
  if (!uploadRes.ok || !uploaded.id) {
    throw new AuthorizationError(
      uploaded.error?.message || "Failed to upload photo to Google Drive",
      502
    );
  }

  const driveFileId = String(uploaded.id);
  const driveWebViewUrl =
    String(uploaded.webViewLink || "") ||
    `https://drive.google.com/file/d/${driveFileId}/view`;

  const photo = await prisma.$transaction(async (tx) => {
    const created = await tx.tripPhoto.create({
      data: {
        tripId: ctx.trip.id,
        uploadedByMemberId: ctx.member?.id ?? null,
        uploaderName: memberFolder.folderName,
        destinationTag: input.destinationTag || "General",
        caption: input.caption?.trim() || null,
        fileName: String(uploaded.name || uploadFileName),
        mimeType: String(uploaded.mimeType || input.mimeType),
        sizeBytes: Number(uploaded.size) || input.buffer.byteLength,
        driveFileId,
        driveFolderId: memberFolder.id,
        driveWebViewUrl,
        driveThumbnailUrl:
          typeof uploaded.thumbnailLink === "string"
            ? uploaded.thumbnailLink
            : null,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "PHOTO_UPLOADED",
        description: `${memberFolder.folderName} uploaded "${created.fileName}" (${created.destinationTag}) to Google Drive`,
      },
    });

    return created;
  });

  return {
    photo: serializeTripPhoto(photo),
    memberFolderName: memberFolder.folderName,
  };
}

function serializeTripPhoto(photo: {
  id: string;
  uploaderName: string;
  uploadedByMemberId: string | null;
  destinationTag: string;
  caption: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  driveFileId: string;
  driveFolderId: string;
  driveWebViewUrl: string;
  createdAt: Date;
}): TripPhotoDTO {
  return {
    id: photo.id,
    uploaderName: photo.uploaderName,
    uploadedByMemberId: photo.uploadedByMemberId,
    destinationTag: photo.destinationTag,
    caption: photo.caption,
    fileName: photo.fileName,
    mimeType: photo.mimeType,
    sizeBytes: photo.sizeBytes,
    driveFileId: photo.driveFileId,
    driveFolderId: photo.driveFolderId,
    driveWebViewUrl: photo.driveWebViewUrl,
    imageUrl: `/api/drive/photos/${photo.id}/image`,
    createdAt: photo.createdAt.toISOString(),
  };
}

export async function getTripPhotosWorkspaceData(
  tripId: string
): Promise<TripPhotosWorkspaceData> {
  const oauthConfigured = Boolean(getGoogleOAuthConfig());
  const [connection, folders, photos] = await Promise.all([
    prisma.driveConnection.findUnique({ where: { tripId } }),
    prisma.driveMemberFolder.findMany({
      where: { tripId },
      orderBy: { folderName: "asc" },
    }),
    prisma.tripPhoto.findMany({
      where: { tripId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const countByFolder = new Map<string, number>();
  for (const p of photos) {
    countByFolder.set(
      p.driveFolderId,
      (countByFolder.get(p.driveFolderId) ?? 0) + 1
    );
  }

  return {
    tripId,
    drive: {
      oauthConfigured,
      connected: Boolean(connection),
      connectedEmail: connection?.connectedEmail ?? null,
      rootFolderId: connection?.rootFolderId ?? null,
      rootFolderName: connection?.rootFolderName ?? DEFAULT_DRIVE_ROOT_FOLDER,
      rootFolderUrl: connection?.rootFolderUrl ?? null,
      isPublicAccess: connection?.isPublicAccess ?? true,
      allowMemberUploads: connection?.allowMemberUploads ?? true,
    },
    folders: folders.map((f) => ({
      id: f.id,
      folderName: f.folderName,
      driveFolderId: f.driveFolderId,
      driveFolderUrl: f.driveFolderUrl,
      photoCount: countByFolder.get(f.driveFolderId) ?? 0,
    })),
    photos: photos.map(serializeTripPhoto),
  };
}

export async function updateDriveSettings(
  ctx: AccessContext,
  input: {
    rootFolderName?: string;
    isPublicAccess?: boolean;
    allowMemberUploads?: boolean;
  }
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can configure Google Drive settings",
      403
    );
  }

  const { accessToken, connection } = await getValidDriveAccessToken(
    ctx.trip.id
  );
  const rootFolder = await ensureRootTripFolder(ctx.trip.id, accessToken);

  if (
    typeof input.rootFolderName === "string" &&
    input.rootFolderName.trim() !== rootFolder.name
  ) {
    const cleanName = sanitizeDriveFolderName(input.rootFolderName);
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        rootFolder.id
      )}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: cleanName }),
      }
    );
  }

  if (
    typeof input.isPublicAccess === "boolean" &&
    input.isPublicAccess !== connection.isPublicAccess
  ) {
    await setDriveFolderPublicAccess(
      accessToken,
      rootFolder.id,
      input.isPublicAccess
    );
  }

  const updated = await prisma.driveConnection.update({
    where: { tripId: ctx.trip.id },
    data: {
      rootFolderName: input.rootFolderName
        ? sanitizeDriveFolderName(input.rootFolderName)
        : undefined,
      isPublicAccess:
        typeof input.isPublicAccess === "boolean"
          ? input.isPublicAccess
          : undefined,
      allowMemberUploads:
        typeof input.allowMemberUploads === "boolean"
          ? input.allowMemberUploads
          : undefined,
    },
  });

  return updated;
}

export async function disconnectGoogleDrive(ctx: AccessContext) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can disconnect Google Drive",
      403
    );
  }

  const existing = await prisma.driveConnection.findUnique({
    where: { tripId: ctx.trip.id },
  });

  if (existing) {
    try {
      const secret = getDriveEncryptionSecret();
      const refreshToken = decryptSecret(existing.encryptedRefreshToken, secret);
      if (refreshToken) {
        await fetch(
          `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(
            refreshToken
          )}`,
          { method: "POST" }
        );
      }
    } catch {
      // Best-effort revocation; always disconnect local link cleanly
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.driveMemberFolder.deleteMany({ where: { tripId: ctx.trip.id } });
    await tx.driveConnection.deleteMany({ where: { tripId: ctx.trip.id } });
    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "DRIVE_DISCONNECTED",
        description: `${ctx.actorName} disconnected Google Drive`,
      },
    });
  });
}

export async function deleteTripPhoto(ctx: AccessContext, photoId: string) {
  const existing = await prisma.tripPhoto.findUnique({
    where: { id: photoId },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Photo not found in this trip", 404);
  }

  const canDelete =
    ctx.isSuperAdmin ||
    (ctx.member && existing.uploadedByMemberId === ctx.member.id);

  if (!canDelete) {
    throw new AuthorizationError(
      "Only the Super Admin or original uploader can remove this photo",
      403
    );
  }

  try {
    const { accessToken } = await getValidDriveAccessToken(ctx.trip.id);
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        existing.driveFileId
      )}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
  } catch {
    // Even if Drive already deleted the file or Drive was disconnected, remove DB link cleanly
  }

  await prisma.$transaction(async (tx) => {
    await tx.tripPhoto.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "PHOTO_DELETED",
        description: `${ctx.actorName} removed photo "${existing.fileName}"`,
      },
    });
  });

  return existing;
}

export async function fetchDrivePhotoStream(
  tripId: string,
  photoId: string
): Promise<{
  body: ArrayBuffer;
  mimeType: string;
  fileName: string;
}> {
  const photo = await prisma.tripPhoto.findUnique({ where: { id: photoId } });
  if (!photo || photo.tripId !== tripId) {
    throw new AuthorizationError("Photo not found", 404);
  }

  const { accessToken } = await getValidDriveAccessToken(tripId);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      photo.driveFileId
    )}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    throw new AuthorizationError("Could not load photo from Google Drive", 502);
  }

  return {
    body: await res.arrayBuffer(),
    mimeType: photo.mimeType,
    fileName: photo.fileName,
  };
}
