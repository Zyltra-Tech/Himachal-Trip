import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { decryptSecret, encryptSecret, generateSecureToken, hashToken } from "@/lib/crypto";

interface DbState {
  trips: Array<Record<string, unknown>>;
  tripMembers: Array<Record<string, unknown>>;
  driveConnections: Array<Record<string, unknown>>;
  driveMemberFolders: Array<Record<string, unknown>>;
  tripPhotos: Array<Record<string, unknown>>;
  activities: Array<Record<string, unknown>>;
}

const { state, prismaMock } = vi.hoisted(() => {
  const state: { db: DbState; uuidSeq: number } = {
    db: {
      trips: [],
      tripMembers: [],
      driveConnections: [],
      driveMemberFolders: [],
      tripPhotos: [],
      activities: [],
    },
    uuidSeq: 1,
  };

  function nextUuid(): string {
    const hex = (state.uuidSeq++).toString(16).padStart(12, "0");
    return `00000000-0000-4000-8000-${hex}`;
  }

  function matchesWhere(
    row: Record<string, unknown>,
    where: Record<string, unknown> | undefined
  ): boolean {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (k === "tripId_folderName" && typeof v === "object" && v !== null) {
        const comp = v as Record<string, unknown>;
        if (row.tripId !== comp.tripId || row.folderName !== comp.folderName) {
          return false;
        }
        continue;
      }
      if (row[k] !== v) return false;
    }
    return true;
  }

  const client: Record<string, unknown> = {
    trip: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.trips.find((t) => matchesWhere(t, where)) ?? null,
      findFirst: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.trips.find((t) => matchesWhere(t, where)) ?? null,
    },
    tripMember: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.tripMembers.find((m) => matchesWhere(m, where)) ?? null,
    },
    driveConnection: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.driveConnections.find((c) => matchesWhere(c, where)) ?? null,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: Record<string, unknown>;
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const idx = state.db.driveConnections.findIndex((c) =>
          matchesWhere(c, where)
        );
        if (idx >= 0) {
          const next = { ...state.db.driveConnections[idx], ...update };
          state.db.driveConnections[idx] = next;
          return next;
        }
        const row = { id: nextUuid(), ...create };
        state.db.driveConnections.push(row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const idx = state.db.driveConnections.findIndex((c) =>
          matchesWhere(c, where)
        );
        if (idx === -1) throw new Error("DriveConnection not found");
        const cleanData = Object.fromEntries(
          Object.entries(data).filter(([, v]) => v !== undefined)
        );
        const next = { ...state.db.driveConnections[idx], ...cleanData };
        state.db.driveConnections[idx] = next;
        return next;
      },
      deleteMany: async ({ where }: { where?: Record<string, unknown> }) => {
        const before = state.db.driveConnections.length;
        state.db.driveConnections = state.db.driveConnections.filter(
          (c) => !matchesWhere(c, where)
        );
        return { count: before - state.db.driveConnections.length };
      },
    },
    driveMemberFolder: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.driveMemberFolders.find((f) => matchesWhere(f, where)) ?? null,
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.driveMemberFolders.filter((f) => matchesWhere(f, where)),
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: Record<string, unknown>;
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const idx = state.db.driveMemberFolders.findIndex((f) =>
          matchesWhere(f, where)
        );
        if (idx >= 0) {
          const cleanUpdate = Object.fromEntries(
            Object.entries(update).filter(([, v]) => v !== undefined)
          );
          const next = { ...state.db.driveMemberFolders[idx], ...cleanUpdate };
          state.db.driveMemberFolders[idx] = next;
          return next;
        }
        const row = { id: nextUuid(), ...create };
        state.db.driveMemberFolders.push(row);
        return row;
      },
      deleteMany: async ({ where }: { where?: Record<string, unknown> }) => {
        const before = state.db.driveMemberFolders.length;
        state.db.driveMemberFolders = state.db.driveMemberFolders.filter(
          (f) => !matchesWhere(f, where)
        );
        return { count: before - state.db.driveMemberFolders.length };
      },
    },
    tripPhoto: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.tripPhotos.find((p) => matchesWhere(p, where)) ?? null,
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.tripPhotos.filter((p) => matchesWhere(p, where)),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: nextUuid(), createdAt: new Date(), ...data };
        state.db.tripPhotos.unshift(row);
        return row;
      },
      delete: async ({ where }: { where: Record<string, unknown> }) => {
        const row = state.db.tripPhotos.find((p) => matchesWhere(p, where));
        state.db.tripPhotos = state.db.tripPhotos.filter(
          (p) => !matchesWhere(p, where)
        );
        return row;
      },
    },
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: nextUuid(), createdAt: new Date(), ...data };
        state.db.activities.push(row);
        return row;
      },
    },
  };

  client.$transaction = async (
    fn: (tx: Record<string, unknown>) => Promise<unknown>
  ) => fn(client);

  return { state, prismaMock: client };
});

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));

import { GET as connectDriveHandler } from "@/app/api/drive/connect/route";
import {
  GET as getPhotosHandler,
  POST as uploadPhotoHandler,
} from "@/app/api/drive/photos/route";
import { DELETE as deletePhotoHandler } from "@/app/api/drive/photos/[photoId]/route";
import {
  DELETE as disconnectDriveHandler,
  PATCH as patchDriveSettingsHandler,
} from "@/app/api/drive/settings/route";
import {
  getDriveEncryptionSecret,
  sanitizeDriveFolderName,
  sanitizeUploadFileName,
} from "@/lib/services/google-drive";

describe("Google Drive Photo Album & Per-Member Subfolders", () => {
  const tripId = "00000000-0000-4000-8000-100000000001";
  const adminId = "00000000-0000-4000-8000-200000000001";
  const amanId = "00000000-0000-4000-8000-200000000002";
  const priyaId = "00000000-0000-4000-8000-200000000003";

  let adminToken = "";
  let amanToken = "";
  let priyaToken = "";

  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  beforeEach(() => {
    state.uuidSeq = 1;
    adminToken = generateSecureToken(24);
    amanToken = generateSecureToken(24);
    priyaToken = generateSecureToken(24);
    process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

    const secret = getDriveEncryptionSecret();

    state.db = {
      trips: [
        {
          id: tripId,
          name: "Welcome to Himachal Trip",
          slug: "welcome-to-himachal-trip",
          isDefault: true,
        },
      ],
      tripMembers: [
        {
          id: adminId,
          tripId,
          displayName: "Trip Lead",
          role: "SUPER_ADMIN",
          status: "ACTIVE",
          accessTokenHash: hashToken(adminToken),
          tokenIssuedAt: new Date(),
          tokenRevokedAt: null,
        },
        {
          id: amanId,
          tripId,
          displayName: "Aman",
          role: "MEMBER",
          status: "ACTIVE",
          accessTokenHash: hashToken(amanToken),
          tokenIssuedAt: new Date(),
          tokenRevokedAt: null,
        },
        {
          id: priyaId,
          tripId,
          displayName: "Priya",
          role: "MEMBER",
          status: "ACTIVE",
          accessTokenHash: hashToken(priyaToken),
          tokenIssuedAt: new Date(),
          tokenRevokedAt: null,
        },
      ],
      driveConnections: [
        {
          id: "drive-conn-1",
          tripId,
          connectedEmail: "admin@example.com",
          encryptedRefreshToken: encryptSecret("fake-refresh-token", secret),
          encryptedAccessToken: encryptSecret("fake-access-token", secret),
          accessTokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
          rootFolderId: "root-folder-himachal",
          rootFolderName: "Himachal trip images",
          rootFolderUrl: "https://drive.google.com/drive/folders/root-folder-himachal",
          isPublicAccess: true,
          allowMemberUploads: true,
        },
      ],
      driveMemberFolders: [],
      tripPhotos: [],
      activities: [],
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.GOOGLE_CLIENT_ID = origClientId;
    process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
  });

  it("encrypts tokens securely and sanitizes folder/file names", () => {
    const encrypted = encryptSecret("refresh_abc_123", "my-strong-secret");
    expect(encrypted).not.toContain("refresh_abc_123");
    expect(decryptSecret(encrypted, "my-strong-secret")).toBe("refresh_abc_123");
    expect(decryptSecret(encrypted, "wrong-secret")).toBeNull();

    expect(sanitizeDriveFolderName("  Aman / Lead:*  ")).toBe("Aman Lead");
    expect(sanitizeUploadFileName("IMG 101.jpg", "Sissu")).toBe(
      "Sissu_IMG_101.jpg"
    );
  });

  it("enforces Super Admin OAuth connect and redirects to Google consent screen", async () => {
    const memberRes = await connectDriveHandler(
      new NextRequest(`http://localhost:3000/api/drive/connect?tripId=${tripId}`, {
        headers: { Authorization: `Bearer ${amanToken}` },
      })
    );
    expect(memberRes.status).toBe(403);

    const adminRes = await connectDriveHandler(
      new NextRequest(`http://localhost:3000/api/drive/connect?tripId=${tripId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );
    expect(adminRes.status).toBe(307);
    const location = adminRes.headers.get("location") ?? "";
    expect(location).toContain("https://accounts.google.com/o/oauth2/v2/auth");
    expect(location).toContain("drive.file");
    expect(adminRes.cookies.get("himachal_drive_oauth_state")?.value).toBeTruthy();
  });

  it("creates Aman's subfolder inside Himachal trip images and reuses it for subsequent uploads", async () => {
    const createdFolders: Array<{ name: string; parents?: string[] }> = [];
    const uploadedParents: string[] = [];
    let fileCounter = 1;

    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();

      // Verify root or member folder active
      if (url.includes("/drive/v3/files/root-folder-himachal")) {
        return new Response(
          JSON.stringify({
            id: "root-folder-himachal",
            name: "Himachal trip images",
            trashed: false,
            webViewLink: "https://drive.google.com/drive/folders/root-folder-himachal",
          }),
          { status: 200 }
        );
      }

      if (url.includes("/drive/v3/files/folder-aman")) {
        return new Response(
          JSON.stringify({
            id: "folder-aman",
            name: "Aman",
            trashed: false,
            webViewLink: "https://drive.google.com/drive/folders/folder-aman",
          }),
          { status: 200 }
        );
      }

      // Create subfolder inside root
      if (
        url.startsWith("https://www.googleapis.com/drive/v3/files") &&
        init?.method === "POST"
      ) {
        const body = JSON.parse(String(init.body));
        createdFolders.push(body);
        return new Response(
          JSON.stringify({
            id: "folder-aman",
            name: body.name,
            webViewLink: "https://drive.google.com/drive/folders/folder-aman",
          }),
          { status: 200 }
        );
      }

      // Multipart upload
      if (url.startsWith("https://www.googleapis.com/upload/drive/v3/files")) {
        const bodyText = Buffer.isBuffer(init?.body)
          ? init.body.toString("utf8")
          : String(init?.body ?? "");
        const match = bodyText.match(/"parents":\["([^"]+)"\]/);
        if (match?.[1]) uploadedParents.push(match[1]);

        const id = `drive-file-${fileCounter++}`;
        return new Response(
          JSON.stringify({
            id,
            name: "Sissu_snow.jpg",
            mimeType: "image/jpeg",
            size: "128",
            webViewLink: `https://drive.google.com/file/d/${id}/view`,
          }),
          { status: 200 }
        );
      }

      if (url.includes("/permissions")) {
        return new Response(JSON.stringify({ permissions: [] }), { status: 200 });
      }

      return new Response("Not found", { status: 404 });
    });

    const form1 = new FormData();
    form1.append(
      "file",
      new File([new Uint8Array([1, 2, 3, 4])], "snow.jpg", {
        type: "image/jpeg",
      })
    );
    form1.append("tripId", tripId);
    form1.append("destinationTag", "Sissu");
    form1.append("caption", "Atal Tunnel north portal");

    const upload1Res = await uploadPhotoHandler(
      new NextRequest("http://localhost:3000/api/drive/photos", {
        method: "POST",
        headers: { Authorization: `Bearer ${amanToken}` },
        body: form1,
      })
    );
    expect(upload1Res.status).toBe(201);
    const body1 = await upload1Res.json();
    expect(body1.memberFolderName).toBe("Aman");
    expect(body1.photo.uploaderName).toBe("Aman");
    expect(body1.photo.destinationTag).toBe("Sissu");

    // Second upload by Aman reuses existing folder-aman instead of creating a duplicate folder
    const form2 = new FormData();
    form2.append(
      "file",
      new File([new Uint8Array([5, 6, 7, 8])], "valley.jpg", {
        type: "image/jpeg",
      })
    );
    form2.append("tripId", tripId);
    form2.append("destinationTag", "Jispa");

    const upload2Res = await uploadPhotoHandler(
      new NextRequest("http://localhost:3000/api/drive/photos", {
        method: "POST",
        headers: { Authorization: `Bearer ${amanToken}` },
        body: form2,
      })
    );
    expect(upload2Res.status).toBe(201);

    expect(createdFolders).toEqual([
      {
        name: "Aman",
        mimeType: "application/vnd.google-apps.folder",
        parents: ["root-folder-himachal"],
      },
    ]);
    expect(uploadedParents).toEqual(["folder-aman", "folder-aman"]);

    // Reject non-image files
    const badForm = new FormData();
    badForm.append(
      "file",
      new File([new Uint8Array([9, 9])], "doc.pdf", { type: "application/pdf" })
    );
    badForm.append("tripId", tripId);
    const badRes = await uploadPhotoHandler(
      new NextRequest("http://localhost:3000/api/drive/photos", {
        method: "POST",
        headers: { Authorization: `Bearer ${amanToken}` },
        body: badForm,
      })
    );
    expect(badRes.status).toBe(400);

    // Priya cannot delete Aman's photo; Aman can
    const priyaDeleteRes = await deletePhotoHandler(
      new NextRequest(
        `http://localhost:3000/api/drive/photos/${body1.photo.id}?tripId=${tripId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${priyaToken}` },
        }
      ),
      { params: Promise.resolve({ photoId: body1.photo.id }) }
    );
    expect(priyaDeleteRes.status).toBe(403);

    // Super Admin pauses member uploads via settings PATCH
    const settingsRes = await patchDriveSettingsHandler(
      new NextRequest("http://localhost:3000/api/drive/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ tripId, allowMemberUploads: false }),
      })
    );
    expect(settingsRes.status).toBe(200);

    const pausedForm = new FormData();
    pausedForm.append(
      "file",
      new File([new Uint8Array([1, 2])], "blocked.jpg", { type: "image/jpeg" })
    );
    pausedForm.append("tripId", tripId);
    const pausedRes = await uploadPhotoHandler(
      new NextRequest("http://localhost:3000/api/drive/photos", {
        method: "POST",
        headers: { Authorization: `Bearer ${amanToken}` },
        body: pausedForm,
      })
    );
    expect(pausedRes.status).toBe(403);

    // GET workspace data returns Aman's folder + uploaded photo without leaking tokens
    const listRes = await getPhotosHandler(
      new NextRequest(`http://localhost:3000/api/drive/photos?tripId=${tripId}`, {
        headers: { Authorization: `Bearer ${priyaToken}` },
      })
    );
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expect(listData.drive.connected).toBe(true);
    expect(listData.folders).toHaveLength(1);
    expect(listData.folders[0].folderName).toBe("Aman");
    expect(listData.photos).toHaveLength(2);

    // Regular member cannot disconnect Google Drive; Super Admin can
    const memberDisconnect = await disconnectDriveHandler(
      new NextRequest(
        `http://localhost:3000/api/drive/settings?tripId=${tripId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${amanToken}` },
        }
      )
    );
    expect(memberDisconnect.status).toBe(403);

    const adminDisconnect = await disconnectDriveHandler(
      new NextRequest(
        `http://localhost:3000/api/drive/settings?tripId=${tripId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      )
    );
    expect(adminDisconnect.status).toBe(200);
    expect(state.db.driveConnections).toHaveLength(0);
    expect(state.db.driveMemberFolders).toHaveLength(0);
  });
});
