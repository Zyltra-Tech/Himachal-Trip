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
import { POST as createMemberHandler } from "@/app/api/members/route";
import { POST as revokeLinkHandler } from "@/app/api/members/[memberId]/revoke-link/route";
import { POST as createCategoryHandler } from "@/app/api/categories/route";
import { POST as createItemHandler } from "@/app/api/items/route";
import { GET as getChecklistHandler } from "@/app/api/checklist/route";
import { POST as toggleHandler } from "@/app/api/checklist/toggle/route";
import { GET as realtimeHandler } from "@/app/api/realtime/route";
import { ADMIN_SESSION_COOKIE } from "@/lib/session";

function jsonReq(
  url: string,
  method: string,
  body?: unknown,
  bearerToken?: string
) {
  return new NextRequest(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

async function readNextSseChunk(
  reader: ReadableStreamDefaultReader<Uint8Array>
): Promise<string> {
  const decoder = new TextDecoder();
  const { value, done } = await reader.read();
  if (done || !value) return "";
  return decoder.decode(value, { stream: true });
}

describe("Real-Time 3-Member Collaborative Checklist (Without Login)", () => {
  const tripAId = "00000000-0000-4000-8000-100000000001";
  const tripBId = "00000000-0000-4000-8000-100000000002";

  let rahulToken = "";
  let amanToken = "";
  let priyaToken = "";
  let vikramTripBToken = "";

  let rahulId = "";
  let amanId = "";
  let priyaId = "";

  let jacketId = "";
  let sweaterId = "";
  let glovesId = "";

  beforeEach(async () => {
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
          name: "Spiti Expedition",
          slug: "spiti-expedition",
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
      appSettings: [],
    };

    // Super Admin initializes Winter Clothes category + 3 products + 3 Trip A members + 1 Trip B member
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

    jacketId = (
      await (
        await createItemHandler(
          jsonReq("http://localhost:3000/api/items", "POST", {
            tripId: tripAId,
            categoryId: category.id,
            name: "Winter Jacket",
          })
        )
      ).json()
    ).item.id;

    sweaterId = (
      await (
        await createItemHandler(
          jsonReq("http://localhost:3000/api/items", "POST", {
            tripId: tripAId,
            categoryId: category.id,
            name: "Sweater",
          })
        )
      ).json()
    ).item.id;

    glovesId = (
      await (
        await createItemHandler(
          jsonReq("http://localhost:3000/api/items", "POST", {
            tripId: tripAId,
            categoryId: category.id,
            name: "Gloves",
          })
        )
      ).json()
    ).item.id;

    const rRes = await (
      await createMemberHandler(
        jsonReq("http://localhost:3000/api/members", "POST", {
          tripId: tripAId,
          displayName: "Rahul",
        })
      )
    ).json();
    rahulId = rRes.member.id;
    rahulToken = String(rRes.accessUrl).split("/access/")[1];

    const aRes = await (
      await createMemberHandler(
        jsonReq("http://localhost:3000/api/members", "POST", {
          tripId: tripAId,
          displayName: "Aman",
        })
      )
    ).json();
    amanId = aRes.member.id;
    amanToken = String(aRes.accessUrl).split("/access/")[1];

    const pRes = await (
      await createMemberHandler(
        jsonReq("http://localhost:3000/api/members", "POST", {
          tripId: tripAId,
          displayName: "Priya",
        })
      )
    ).json();
    priyaId = pRes.member.id;
    priyaToken = String(pRes.accessUrl).split("/access/")[1];

    const vRes = await (
      await createMemberHandler(
        jsonReq("http://localhost:3000/api/members", "POST", {
          tripId: tripBId,
          displayName: "Vikram",
        })
      )
    ).json();
    vikramTripBToken = String(vRes.accessUrl).split("/access/")[1];

    // Clear admin cookie so subsequent requests test pure member access tokens
    state.cookieJar = {};
  });

  it("broadcasts live updates across 3 concurrent member SSE sessions, updates progress, blocks cross-member/cross-trip tampering, handles revocation, and syncs on reconnect", async () => {
    // 1. Open 3 separate member SSE sessions (Rahul, Aman, Priya)
    const rahulAbort = new AbortController();
    const amanAbort = new AbortController();
    const priyaAbort = new AbortController();

    const rahulSse = await realtimeHandler(
      new NextRequest(
        `http://localhost:3000/api/realtime?tripId=${tripAId}`,
        {
          headers: { Authorization: `Bearer ${rahulToken}` },
          signal: rahulAbort.signal,
        }
      )
    );
    const amanSse = await realtimeHandler(
      new NextRequest(
        `http://localhost:3000/api/realtime?tripId=${tripAId}`,
        {
          headers: { Authorization: `Bearer ${amanToken}` },
          signal: amanAbort.signal,
        }
      )
    );
    const priyaSse = await realtimeHandler(
      new NextRequest(
        `http://localhost:3000/api/realtime?tripId=${tripAId}`,
        {
          headers: { Authorization: `Bearer ${priyaToken}` },
          signal: priyaAbort.signal,
        }
      )
    );

    expect(rahulSse.status).toBe(200);
    expect(amanSse.status).toBe(200);
    expect(priyaSse.status).toBe(200);

    const rahulReader = rahulSse.body!.getReader();
    const amanReader = amanSse.body!.getReader();
    const priyaReader = priyaSse.body!.getReader();

    // Verify initial connected events
    expect(await readNextSseChunk(rahulReader)).toContain("event: connected");
    expect(await readNextSseChunk(amanReader)).toContain("event: connected");
    expect(await readNextSseChunk(priyaReader)).toContain("event: connected");

    // 2. Unauthorized cross-trip SSE subscription is rejected
    const crossTripSse = await realtimeHandler(
      new NextRequest(
        `http://localhost:3000/api/realtime?tripId=${tripAId}`,
        {
          headers: { Authorization: `Bearer ${vikramTripBToken}` },
        }
      )
    );
    expect(crossTripSse.status).toBe(401);

    // 3. Rahul checks Winter Jacket -> Aman and Priya immediately receive the SSE broadcast
    const rahulToggle = await toggleHandler(
      jsonReq(
        "http://localhost:3000/api/checklist/toggle",
        "POST",
        { tripId: tripAId, itemId: jacketId, isCompleted: true },
        rahulToken
      )
    );
    expect(rahulToggle.status).toBe(200);

    const amanMsg1 = await readNextSseChunk(amanReader);
    const priyaMsg1 = await readNextSseChunk(priyaReader);
    const rahulMsg1 = await readNextSseChunk(rahulReader);

    for (const chunk of [amanMsg1, priyaMsg1, rahulMsg1]) {
      expect(chunk).toContain("event: trip-update");
      expect(chunk).toContain('"actorName":"Rahul"');
      expect(chunk).toContain('"itemName":"Winter Jacket"');
      expect(chunk).toContain('"isCompleted":true');
      // Never expose private tokens in broadcast events
      expect(chunk).not.toContain(rahulToken);
      expect(chunk).not.toContain(amanToken);
      expect(chunk).not.toContain(priyaToken);
    }

    // 4. Aman checks Gloves -> everyone receives live update + progress updates dynamically
    const amanToggle = await toggleHandler(
      jsonReq(
        "http://localhost:3000/api/checklist/toggle",
        "POST",
        { tripId: tripAId, itemId: glovesId, isCompleted: true },
        amanToken
      )
    );
    expect(amanToggle.status).toBe(200);

    const rahulMsg2 = await readNextSseChunk(rahulReader);
    const priyaMsg2 = await readNextSseChunk(priyaReader);
    await readNextSseChunk(amanReader);

    expect(rahulMsg2).toContain('"actorName":"Aman"');
    expect(rahulMsg2).toContain('"itemName":"Gloves"');
    expect(priyaMsg2).toContain('"actorName":"Aman"');

    // Verify dynamic progress calculation from PostgreSQL records (2 checks out of 3*3 = 22%)
    const boardRes = await getChecklistHandler(
      new NextRequest(
        `http://localhost:3000/api/checklist?tripId=${tripAId}`,
        { headers: { Authorization: `Bearer ${priyaToken}` } }
      )
    );
    const board = await boardRes.json();
    expect(board.progress.overallPercentage).toBe(22);
    expect(board.progress.items[jacketId].packedCount).toBe(1);
    expect(board.progress.items[glovesId].packedCount).toBe(1);

    // 5. Rahul cannot modify Aman's checkbox; Priya cannot modify Rahul's checkbox
    const rahulSpoofAman = await toggleHandler(
      jsonReq(
        "http://localhost:3000/api/checklist/toggle",
        "POST",
        {
          tripId: tripAId,
          itemId: sweaterId,
          memberId: amanId,
          isCompleted: true,
        },
        rahulToken
      )
    );
    expect(rahulSpoofAman.status).toBe(403);

    const priyaSpoofRahul = await toggleHandler(
      jsonReq(
        "http://localhost:3000/api/checklist/toggle",
        "POST",
        {
          tripId: tripAId,
          itemId: jacketId,
          memberId: rahulId,
          isCompleted: false,
        },
        priyaToken
      )
    );
    expect(priyaSpoofRahul.status).toBe(403);

    // 6. Revoking Priya's access link disconnects her SSE stream immediately and rejects future requests
    const adminLoginRes = await adminLoginHandler(
      jsonReq("http://localhost:3000/api/admin/login", "POST", {
        accessKey: process.env.ADMIN_ACCESS_KEY,
      })
    );
    state.cookieJar[ADMIN_SESSION_COOKIE] = adminLoginRes.cookies.get(
      ADMIN_SESSION_COOKIE
    )?.value;

    const revokeRes = await revokeLinkHandler(
      jsonReq(
        `http://localhost:3000/api/members/${priyaId}/revoke-link?tripId=${tripAId}`,
        "POST"
      ),
      { params: Promise.resolve({ memberId: priyaId }) }
    );
    expect(revokeRes.status).toBe(200);
    state.cookieJar = {};

    const priyaRevokeMsg = await readNextSseChunk(priyaReader);
    expect(priyaRevokeMsg).toContain("event: session-revoked");

    // Subsequent SSE or toggle with Priya's revoked token is rejected
    const priyaAfterRevokeSse = await realtimeHandler(
      new NextRequest(
        `http://localhost:3000/api/realtime?tripId=${tripAId}`,
        { headers: { Authorization: `Bearer ${priyaToken}` } }
      )
    );
    expect(priyaAfterRevokeSse.status).toBe(401);

    // 7. Aman disconnects temporarily while Rahul checks Sweater -> Aman reconnects and fetches latest DB state
    amanAbort.abort();
    await readNextSseChunk(rahulReader); // consume member_updated from Priya's revocation

    const rahulSweaterToggle = await toggleHandler(
      jsonReq(
        "http://localhost:3000/api/checklist/toggle",
        "POST",
        { tripId: tripAId, itemId: sweaterId, isCompleted: true },
        rahulToken
      )
    );
    expect(rahulSweaterToggle.status).toBe(200);

    // Aman reconnects and syncs latest DB state
    const amanReconnectSse = await realtimeHandler(
      new NextRequest(
        `http://localhost:3000/api/realtime?tripId=${tripAId}`,
        { headers: { Authorization: `Bearer ${amanToken}` } }
      )
    );
    expect(amanReconnectSse.status).toBe(200);

    const amanLatestBoardRes = await getChecklistHandler(
      new NextRequest(
        `http://localhost:3000/api/checklist?tripId=${tripAId}`,
        { headers: { Authorization: `Bearer ${amanToken}` } }
      )
    );
    const amanLatestBoard = await amanLatestBoardRes.json();
    expect(amanLatestBoard.completionMatrix[`${sweaterId}:${rahulId}`]).toBe(
      true
    );
    expect(amanLatestBoard.completionMatrix[`${jacketId}:${rahulId}`]).toBe(
      true
    );
    expect(amanLatestBoard.completionMatrix[`${glovesId}:${amanId}`]).toBe(
      true
    );

    // Verify activity logs captured all actions with timestamps and zero raw tokens
    const logBlob = JSON.stringify(state.db.activities);
    expect(logBlob).toContain("Rahul checked Winter Jacket");
    expect(logBlob).toContain("Aman checked Gloves");
    expect(logBlob).toContain("Rahul checked Sweater");
    expect(logBlob).not.toContain(rahulToken);
    expect(logBlob).not.toContain(amanToken);
    expect(logBlob).not.toContain(priyaToken);

    rahulAbort.abort();
    priyaAbort.abort();
  });
});
