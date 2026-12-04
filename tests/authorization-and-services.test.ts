import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

interface DbState {
  trips: Array<Record<string, unknown>>;
  tripMembers: Array<Record<string, unknown>>;
  categories: Array<Record<string, unknown>>;
  items: Array<Record<string, unknown>>;
  completions: Array<Record<string, unknown>>;
  activities: Array<Record<string, unknown>>;
  appSettings: Array<Record<string, unknown>>;
}

const { state, prismaMock } = vi.hoisted(() => {
  const state: {
    db: DbState;
    cookieJar: Record<string, string | undefined>;
    uuidSeq: number;
  } = {
    db: {
      trips: [],
      tripMembers: [],
      categories: [],
      items: [],
      completions: [],
      activities: [],
      appSettings: [],
    },
    cookieJar: {},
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
      if (k === "NOT" && v && typeof v === "object") {
        if (matchesWhere(row, v as Record<string, unknown>)) return false;
        continue;
      }
      if (
        v &&
        typeof v === "object" &&
        !Array.isArray(v) &&
        !(v instanceof Date)
      ) {
        const cond = v as Record<string, unknown>;
        if ("equals" in cond) {
          const a = String(row[k] ?? "");
          const b = String(cond.equals ?? "");
          if (cond.mode === "insensitive") {
            if (a.toLowerCase() !== b.toLowerCase()) return false;
          } else if (a !== b) {
            return false;
          }
          continue;
        }
        if ("in" in cond && Array.isArray(cond.in)) {
          if (!cond.in.includes(row[k])) return false;
          continue;
        }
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
      update: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const idx = state.db.trips.findIndex((t) => matchesWhere(t, where));
        if (idx === -1) throw new Error("Trip not found");
        state.db.trips[idx] = {
          ...state.db.trips[idx],
          ...data,
          updatedAt: new Date(),
        };
        return state.db.trips[idx];
      },
    },
    tripMember: {
      findUnique: async ({
        where,
        include,
      }: {
        where: Record<string, unknown>;
        include?: Record<string, unknown>;
      }) => {
        const row = state.db.tripMembers.find((m) => matchesWhere(m, where));
        if (!row) return null;
        if (include?.trip) {
          return {
            ...row,
            trip: state.db.trips.find((t) => t.id === row.tripId) ?? null,
          };
        }
        return row;
      },
      findFirst: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.tripMembers.find((m) => matchesWhere(m, where)) ?? null,
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.tripMembers.filter((m) => matchesWhere(m, where)),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row: Record<string, unknown> = {
          id: nextUuid(),
          joinedAt: new Date(),
          removedAt: null,
          tokenRevokedAt: null,
          lastAccessedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        state.db.tripMembers.push(row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const idx = state.db.tripMembers.findIndex((m) =>
          matchesWhere(m, where)
        );
        if (idx === -1) throw new Error("Member not found");
        state.db.tripMembers[idx] = {
          ...state.db.tripMembers[idx],
          ...data,
          updatedAt: new Date(),
        };
        return state.db.tripMembers[idx];
      },
    },
    category: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.categories.find((c) => matchesWhere(c, where)) ?? null,
      findFirst: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.categories.find((c) => matchesWhere(c, where)) ?? null,
      findMany: async ({
        where,
        include,
      }: {
        where?: Record<string, unknown>;
        include?: Record<string, unknown>;
      }) => {
        const rows = state.db.categories.filter((c) => matchesWhere(c, where));
        if (include?.items) {
          return rows.map((c) => ({
            ...c,
            items: state.db.items.filter((i) => i.categoryId === c.id),
          }));
        }
        return rows;
      },
      aggregate: async ({ where }: { where: Record<string, unknown> }) => {
        const rows = state.db.categories.filter((c) => matchesWhere(c, where));
        const max = rows.reduce(
          (acc, r) => Math.max(acc, Number(r.sortOrder ?? 0)),
          0
        );
        return { _max: { sortOrder: rows.length ? max : null } };
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row: Record<string, unknown> = {
          id: nextUuid(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        state.db.categories.push(row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const idx = state.db.categories.findIndex((c) =>
          matchesWhere(c, where)
        );
        state.db.categories[idx] = { ...state.db.categories[idx], ...data };
        return state.db.categories[idx];
      },
      delete: async ({ where }: { where: Record<string, unknown> }) => {
        const row = state.db.categories.find((c) => matchesWhere(c, where));
        state.db.categories = state.db.categories.filter(
          (c) => !matchesWhere(c, where)
        );
        const removedItemIds = new Set(
          state.db.items
            .filter((i) => i.categoryId === row?.id)
            .map((i) => i.id)
        );
        state.db.items = state.db.items.filter(
          (i) => i.categoryId !== row?.id
        );
        state.db.completions = state.db.completions.filter(
          (c) => !removedItemIds.has(c.itemId)
        );
        return row;
      },
    },
    checklistItem: {
      findUnique: async ({
        where,
        include,
      }: {
        where: Record<string, unknown>;
        include?: Record<string, unknown>;
      }) => {
        const row = state.db.items.find((i) => matchesWhere(i, where));
        if (!row) return null;
        if (include?.category) {
          return {
            ...row,
            category:
              state.db.categories.find((c) => c.id === row.categoryId) ?? null,
          };
        }
        return row;
      },
      findFirst: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.items.find((i) => matchesWhere(i, where)) ?? null,
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.items.filter((i) => matchesWhere(i, where)),
      aggregate: async ({ where }: { where: Record<string, unknown> }) => {
        const rows = state.db.items.filter((i) => matchesWhere(i, where));
        const max = rows.reduce(
          (acc, r) => Math.max(acc, Number(r.sortOrder ?? 0)),
          0
        );
        return { _max: { sortOrder: rows.length ? max : null } };
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row: Record<string, unknown> = {
          id: nextUuid(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        state.db.items.push(row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const idx = state.db.items.findIndex((i) => matchesWhere(i, where));
        state.db.items[idx] = { ...state.db.items[idx], ...data };
        return state.db.items[idx];
      },
      delete: async ({ where }: { where: Record<string, unknown> }) => {
        const row = state.db.items.find((i) => matchesWhere(i, where));
        state.db.items = state.db.items.filter(
          (i) => !matchesWhere(i, where)
        );
        state.db.completions = state.db.completions.filter(
          (c) => c.itemId !== row?.id
        );
        return row;
      },
    },
    checklistCompletion: {
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.completions.filter((c) => matchesWhere(c, where)),
      count: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.completions.filter((c) => matchesWhere(c, where)).length,
      createMany: async ({
        data,
        skipDuplicates,
      }: {
        data: Array<Record<string, unknown>>;
        skipDuplicates?: boolean;
      }) => {
        let count = 0;
        for (const row of data) {
          const exists = state.db.completions.some(
            (c) => c.itemId === row.itemId && c.memberId === row.memberId
          );
          if (exists) {
            if (skipDuplicates) continue;
            throw new Error("Unique constraint violation");
          }
          state.db.completions.push({
            id: nextUuid(),
            completedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...row,
          });
          count++;
        }
        return { count };
      },
      upsert: async ({
        where,
        update,
        create,
      }: {
        where: Record<string, unknown>;
        update: Record<string, unknown>;
        create: Record<string, unknown>;
      }) => {
        const flat = where.itemId_memberId
          ? (where.itemId_memberId as Record<string, unknown>)
          : where;
        const idx = state.db.completions.findIndex((c) =>
          matchesWhere(c, flat)
        );
        if (idx >= 0) {
          state.db.completions[idx] = {
            ...state.db.completions[idx],
            ...update,
            updatedAt: new Date(),
          };
          return state.db.completions[idx];
        }
        const row: Record<string, unknown> = {
          id: nextUuid(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...create,
        };
        state.db.completions.push(row);
        return row;
      },
    },
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row: Record<string, unknown> = {
          id: nextUuid(),
          createdAt: new Date(),
          ...data,
        };
        state.db.activities.push(row);
        return row;
      },
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.activities.filter((a) => matchesWhere(a, where)),
    },
    appSettings: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.appSettings.find((s) => matchesWhere(s, where)) ?? null,
      upsert: async ({
        where,
        update,
        create,
      }: {
        where: Record<string, unknown>;
        update: Record<string, unknown>;
        create: Record<string, unknown>;
      }) => {
        const idx = state.db.appSettings.findIndex((s) =>
          matchesWhere(s, where)
        );
        if (idx >= 0) {
          state.db.appSettings[idx] = {
            ...state.db.appSettings[idx],
            ...update,
          };
          return state.db.appSettings[idx];
        }
        const row: Record<string, unknown> = { id: nextUuid(), ...create };
        state.db.appSettings.push(row);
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
    get: (name: string) =>
      state.cookieJar[name] ? { value: state.cookieJar[name]! } : undefined,
  }),
}));

import { POST as adminLoginHandler } from "@/app/api/admin/login/route";
import { POST as verifyAccessHandler } from "@/app/api/access/verify/route";
import {
  GET as listMembersHandler,
  POST as createMemberHandler,
} from "@/app/api/members/route";
import { POST as regenerateLinkHandler } from "@/app/api/members/[memberId]/regenerate-link/route";
import { POST as revokeLinkHandler } from "@/app/api/members/[memberId]/revoke-link/route";
import { POST as createCategoryHandler } from "@/app/api/categories/route";
import { DELETE as deleteCategoryHandler } from "@/app/api/categories/[categoryId]/route";
import { POST as createItemHandler } from "@/app/api/items/route";
import { DELETE as deleteItemHandler } from "@/app/api/items/[itemId]/route";
import { POST as toggleHandler } from "@/app/api/checklist/toggle/route";
import { PATCH as updateTripHandler } from "@/app/api/trip/route";
import { hashToken } from "@/lib/crypto";
import { ADMIN_SESSION_COOKIE, MEMBER_SESSION_COOKIE } from "@/lib/session";

function jsonReq(url: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Authentication-Free Token Access, RBAC, Revocation & Checklist Ownership", () => {
  const tripAId = "00000000-0000-4000-8000-100000000001";
  const tripBId = "00000000-0000-4000-8000-100000000002";

  beforeEach(() => {
    process.env.AUTH_SECRET = "test-signing-secret-for-himachal-trip-32";
    process.env.ADMIN_ACCESS_KEY = "super-secret-himachal-admin-key";

    state.cookieJar = {};
    state.db = {
      trips: [
        {
          id: tripAId,
          name: "Welcome to Himachal Trip",
          slug: "welcome-to-himachal-trip",
          subtitle: "Manali • Sissu • Jispa • Sethan • Kasol",
          isDefault: true,
          allowMemberCategoryCreate: false,
          allowMemberItemCreate: true,
          allowMemberItemEdit: false,
          allowMemberItemDelete: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: tripBId,
          name: "Spiti Winter Expedition",
          slug: "spiti-winter",
          subtitle: "Kaza • Tabo",
          isDefault: false,
          allowMemberCategoryCreate: false,
          allowMemberItemCreate: false,
          allowMemberItemEdit: false,
          allowMemberItemDelete: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      tripMembers: [],
      categories: [],
      items: [],
      completions: [],
      activities: [],
      appSettings: [
        {
          id: "00000000-0000-0000-0000-000000000099",
          key: "global",
          siteName: "Welcome to Himachal Trip",
          snowfallDefaultEnabled: true,
          realtimeSyncIntervalMs: 15000,
          maintenanceMode: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };
  });

  it("authenticates Super Admin with ADMIN_ACCESS_KEY and blocks invalid keys", async () => {
    const badLogin = await adminLoginHandler(
      jsonReq("http://localhost:3000/api/admin/login", "POST", {
        accessKey: "wrong-key",
      })
    );
    expect(badLogin.status).toBe(401);

    const goodLogin = await adminLoginHandler(
      jsonReq("http://localhost:3000/api/admin/login", "POST", {
        accessKey: process.env.ADMIN_ACCESS_KEY,
      })
    );
    expect(goodLogin.status).toBe(200);
    const adminCookie = goodLogin.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    expect(adminCookie).toBeTruthy();
  });

  it("creates members with hashed tokens, issues private links, auto-creates completions, and never logs raw tokens", async () => {
    const loginRes = await adminLoginHandler(
      jsonReq("http://localhost:3000/api/admin/login", "POST", {
        accessKey: process.env.ADMIN_ACCESS_KEY,
      })
    );
    state.cookieJar[ADMIN_SESSION_COOKIE] = loginRes.cookies.get(
      ADMIN_SESSION_COOKIE
    )?.value;

    // Create category & product first
    const catRes = await createCategoryHandler(
      jsonReq("http://localhost:3000/api/categories", "POST", {
        tripId: tripAId,
        name: "Winter Clothes",
      })
    );
    const { category } = await catRes.json();

    const itemRes = await createItemHandler(
      jsonReq("http://localhost:3000/api/items", "POST", {
        tripId: tripAId,
        categoryId: category.id,
        name: "Winter Jacket",
      })
    );
    const { item } = await itemRes.json();

    // Super Admin adds Rahul & Aman
    const rahulRes = await createMemberHandler(
      jsonReq("http://localhost:3000/api/members", "POST", {
        tripId: tripAId,
        displayName: "Rahul",
      })
    );
    expect(rahulRes.status).toBe(201);
    const rahulData = await rahulRes.json();
    const rahulRawToken = String(rahulData.accessUrl).split("/access/")[1];
    expect(rahulRawToken.length).toBeGreaterThanOrEqual(40);

    // Stored token in DB is SHA-256 hash, never raw token
    const storedRahul = state.db.tripMembers.find(
      (m) => m.id === rahulData.member.id
    )!;
    expect(storedRahul.accessTokenHash).toBe(hashToken(rahulRawToken));
    expect(storedRahul.accessTokenHash).not.toBe(rahulRawToken);

    // Activity logs never contain raw tokens
    const logBlob = JSON.stringify(state.db.activities);
    expect(logBlob).not.toContain(rahulRawToken);

    // Rahul automatically received an unchecked completion row for Winter Jacket
    const rahulComp = state.db.completions.find(
      (c) => c.itemId === item.id && c.memberId === rahulData.member.id
    );
    expect(rahulComp).toBeDefined();
    expect(rahulComp!.isCompleted).toBe(false);
  });

  it("enforces individual checkbox ownership, ignores/rejects frontend memberId spoofing, and blocks member admin access", async () => {
    // Admin sets up category, item, Rahul, and Aman
    const loginRes = await adminLoginHandler(
      jsonReq("http://localhost:3000/api/admin/login", "POST", {
        accessKey: process.env.ADMIN_ACCESS_KEY,
      })
    );
    state.cookieJar[ADMIN_SESSION_COOKIE] = loginRes.cookies.get(
      ADMIN_SESSION_COOKIE
    )?.value;

    const catRes = await createCategoryHandler(
      jsonReq("http://localhost:3000/api/categories", "POST", {
        tripId: tripAId,
        name: "Winter Clothes",
      })
    );
    const { category } = await catRes.json();
    const itemRes = await createItemHandler(
      jsonReq("http://localhost:3000/api/items", "POST", {
        tripId: tripAId,
        categoryId: category.id,
        name: "Thermal Wear",
      })
    );
    const { item } = await itemRes.json();

    const rahulRes = await createMemberHandler(
      jsonReq("http://localhost:3000/api/members", "POST", {
        tripId: tripAId,
        displayName: "Rahul",
      })
    );
    const rahulData = await rahulRes.json();
    const rahulToken = String(rahulData.accessUrl).split("/access/")[1];

    const amanRes = await createMemberHandler(
      jsonReq("http://localhost:3000/api/members", "POST", {
        tripId: tripAId,
        displayName: "Aman",
      })
    );
    const amanData = await amanRes.json();

    // Admin without member link cannot toggle any member's checkbox
    const adminToggle = await toggleHandler(
      jsonReq("http://localhost:3000/api/checklist/toggle", "POST", {
        tripId: tripAId,
        itemId: item.id,
        memberId: rahulData.member.id,
        isCompleted: true,
      })
    );
    expect(adminToggle.status).toBe(403);

    // Switch session: clear admin cookie and verify Rahul's private link
    state.cookieJar = {};
    const verifyRes = await verifyAccessHandler(
      jsonReq("http://localhost:3000/api/access/verify", "POST", {
        token: rahulToken,
      })
    );
    expect(verifyRes.status).toBe(200);
    state.cookieJar[MEMBER_SESSION_COOKIE] = verifyRes.cookies.get(
      MEMBER_SESSION_COOKIE
    )?.value;

    // Rahul toggles his own checkbox without even supplying memberId -> derives strictly from cookie
    const ownToggle = await toggleHandler(
      jsonReq("http://localhost:3000/api/checklist/toggle", "POST", {
        tripId: tripAId,
        itemId: item.id,
        isCompleted: true,
      })
    );
    expect(ownToggle.status).toBe(200);
    const ownComp = state.db.completions.find(
      (c) => c.itemId === item.id && c.memberId === rahulData.member.id
    );
    expect(ownComp?.isCompleted).toBe(true);

    // Rahul attempts to spoof Aman's memberId in request body -> 403 Forbidden
    const spoofToggle = await toggleHandler(
      jsonReq("http://localhost:3000/api/checklist/toggle", "POST", {
        tripId: tripAId,
        itemId: item.id,
        memberId: amanData.member.id,
        isCompleted: true,
      })
    );
    expect(spoofToggle.status).toBe(403);

    // Member cannot access Super Admin actions
    const memberCreateAttempt = await createMemberHandler(
      jsonReq("http://localhost:3000/api/members", "POST", {
        tripId: tripAId,
        displayName: "Intruder",
      })
    );
    expect(memberCreateAttempt.status).toBe(403);

    const catDeleteAttempt = await deleteCategoryHandler(
      jsonReq(
        `http://localhost:3000/api/categories/${category.id}?tripId=${tripAId}`,
        "DELETE"
      ),
      { params: Promise.resolve({ categoryId: category.id }) }
    );
    expect(catDeleteAttempt.status).toBe(403);

    const itemDeleteAttempt = await deleteItemHandler(
      jsonReq(
        `http://localhost:3000/api/items/${item.id}?tripId=${tripAId}`,
        "DELETE"
      ),
      { params: Promise.resolve({ itemId: item.id }) }
    );
    expect(itemDeleteAttempt.status).toBe(403);

    const tripPatchAttempt = await updateTripHandler(
      jsonReq("http://localhost:3000/api/trip", "PATCH", {
        tripId: tripAId,
        allowMemberItemDelete: true,
      })
    );
    expect(tripPatchAttempt.status).toBe(403);
  });

  it("immediately invalidates old links and active browser cookies on token regeneration and revocation", async () => {
    const loginRes = await adminLoginHandler(
      jsonReq("http://localhost:3000/api/admin/login", "POST", {
        accessKey: process.env.ADMIN_ACCESS_KEY,
      })
    );
    const adminCookie = loginRes.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    state.cookieJar[ADMIN_SESSION_COOKIE] = adminCookie;

    const catRes = await createCategoryHandler(
      jsonReq("http://localhost:3000/api/categories", "POST", {
        tripId: tripAId,
        name: "Electronics",
      })
    );
    const { category } = await catRes.json();
    const itemRes = await createItemHandler(
      jsonReq("http://localhost:3000/api/items", "POST", {
        tripId: tripAId,
        categoryId: category.id,
        name: "Power Bank",
      })
    );
    const { item } = await itemRes.json();

    const priyaRes = await createMemberHandler(
      jsonReq("http://localhost:3000/api/members", "POST", {
        tripId: tripAId,
        displayName: "Priya",
      })
    );
    const priyaData = await priyaRes.json();
    const token1 = String(priyaData.accessUrl).split("/access/")[1];

    // Priya opens token1 and gets cookie1
    state.cookieJar = {};
    const v1 = await verifyAccessHandler(
      jsonReq("http://localhost:3000/api/access/verify", "POST", {
        token: token1,
      })
    );
    expect(v1.status).toBe(200);
    const priyaCookie1 = v1.cookies.get(MEMBER_SESSION_COOKIE)?.value;

    // Super Admin regenerates Priya's link
    state.cookieJar = { [ADMIN_SESSION_COOKIE]: adminCookie };
    const regenRes = await regenerateLinkHandler(
      jsonReq(
        `http://localhost:3000/api/members/${priyaData.member.id}/regenerate-link?tripId=${tripAId}`,
        "POST"
      ),
      { params: Promise.resolve({ memberId: priyaData.member.id }) }
    );
    expect(regenRes.status).toBe(200);
    const regenData = await regenRes.json();
    const token2 = String(regenData.accessUrl).split("/access/")[1];
    expect(token2).not.toBe(token1);

    // Old link token1 is rejected
    const oldTokenAttempt = await verifyAccessHandler(
      jsonReq("http://localhost:3000/api/access/verify", "POST", {
        token: token1,
      })
    );
    expect(oldTokenAttempt.status).toBe(401);

    // Old browser cookie1 is ALSO immediately rejected
    state.cookieJar = { [MEMBER_SESSION_COOKIE]: priyaCookie1 };
    const staleCookieToggle = await toggleHandler(
      jsonReq("http://localhost:3000/api/checklist/toggle", "POST", {
        tripId: tripAId,
        itemId: item.id,
        isCompleted: true,
      })
    );
    expect(staleCookieToggle.status).toBe(401);

    // New link token2 succeeds and authorizes toggles
    const v2 = await verifyAccessHandler(
      jsonReq("http://localhost:3000/api/access/verify", "POST", {
        token: token2,
      })
    );
    expect(v2.status).toBe(200);
    state.cookieJar = {
      [MEMBER_SESSION_COOKIE]: v2.cookies.get(MEMBER_SESSION_COOKIE)?.value,
    };
    const validToggle = await toggleHandler(
      jsonReq("http://localhost:3000/api/checklist/toggle", "POST", {
        tripId: tripAId,
        itemId: item.id,
        isCompleted: true,
      })
    );
    expect(validToggle.status).toBe(200);

    // Super Admin revokes Priya's link -> cookie2 immediately fails
    state.cookieJar = { [ADMIN_SESSION_COOKIE]: adminCookie };
    const revokeRes = await revokeLinkHandler(
      jsonReq(
        `http://localhost:3000/api/members/${priyaData.member.id}/revoke-link?tripId=${tripAId}`,
        "POST"
      ),
      { params: Promise.resolve({ memberId: priyaData.member.id }) }
    );
    expect(revokeRes.status).toBe(200);

    state.cookieJar = {
      [MEMBER_SESSION_COOKIE]: v2.cookies.get(MEMBER_SESSION_COOKIE)?.value,
    };
    const afterRevokeToggle = await toggleHandler(
      jsonReq("http://localhost:3000/api/checklist/toggle", "POST", {
        tripId: tripAId,
        itemId: item.id,
        isCompleted: false,
      })
    );
    expect(afterRevokeToggle.status).toBe(401);
  });

  it("prevents cross-trip data access using a member token from another trip", async () => {
    const loginRes = await adminLoginHandler(
      jsonReq("http://localhost:3000/api/admin/login", "POST", {
        accessKey: process.env.ADMIN_ACCESS_KEY,
      })
    );
    state.cookieJar[ADMIN_SESSION_COOKIE] = loginRes.cookies.get(
      ADMIN_SESSION_COOKIE
    )?.value;

    // Create category & item in Trip A
    const catA = await createCategoryHandler(
      jsonReq("http://localhost:3000/api/categories", "POST", {
        tripId: tripAId,
        name: "Trip A Gear",
      })
    );
    const { category: tripACat } = await catA.json();
    const itemA = await createItemHandler(
      jsonReq("http://localhost:3000/api/items", "POST", {
        tripId: tripAId,
        categoryId: tripACat.id,
        name: "Snow Shoes",
      })
    );
    const { item: tripAItem } = await itemA.json();

    // Create member Vikram in Trip B
    const vikramRes = await createMemberHandler(
      jsonReq("http://localhost:3000/api/members", "POST", {
        tripId: tripBId,
        displayName: "Vikram",
      })
    );
    const vikramData = await vikramRes.json();
    const vikramToken = String(vikramData.accessUrl).split("/access/")[1];

    // Switch to Vikram's Trip B member session
    state.cookieJar = {};
    const vRes = await verifyAccessHandler(
      jsonReq("http://localhost:3000/api/access/verify", "POST", {
        token: vikramToken,
      })
    );
    state.cookieJar[MEMBER_SESSION_COOKIE] = vRes.cookies.get(
      MEMBER_SESSION_COOKIE
    )?.value;

    // Vikram tries to read Trip A members -> 401/403 denied
    const crossMembers = await listMembersHandler(
      new NextRequest(`http://localhost:3000/api/members?tripId=${tripAId}`)
    );
    expect(crossMembers.status).toBe(401);

    // Vikram tries to toggle Trip A's item -> 401/404 denied
    const crossToggle = await toggleHandler(
      jsonReq("http://localhost:3000/api/checklist/toggle", "POST", {
        tripId: tripAId,
        itemId: tripAItem.id,
        isCompleted: true,
      })
    );
    expect(crossToggle.status).toBe(401);
  });
});
