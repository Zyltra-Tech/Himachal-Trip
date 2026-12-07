import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { generateSecureToken, hashToken } from "@/lib/crypto";

interface DbState {
  trips: Array<Record<string, unknown>>;
  tripMembers: Array<Record<string, unknown>>;
  walletTransactions: Array<Record<string, unknown>>;
  activities: Array<Record<string, unknown>>;
}

const { state, prismaMock } = vi.hoisted(() => {
  const state: { db: DbState; uuidSeq: number } = {
    db: {
      trips: [],
      tripMembers: [],
      walletTransactions: [],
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
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.tripMembers.filter((m) => matchesWhere(m, where)),
      count: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.tripMembers.filter((m) => matchesWhere(m, where)).length,
    },
    walletTransaction: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.walletTransactions.find((w) => matchesWhere(w, where)) ?? null,
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.walletTransactions
          .filter((w) => matchesWhere(w, where))
          .sort(
            (a, b) =>
              new Date(String(a.occurredAt)).getTime() -
              new Date(String(b.occurredAt)).getTime()
          ),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const now = new Date(Date.now() + state.uuidSeq * 10);
        const row = {
          id: nextUuid(),
          occurredAt: now,
          createdAt: now,
          ...data,
        };
        state.db.walletTransactions.push(row);
        return row;
      },
      delete: async ({ where }: { where: Record<string, unknown> }) => {
        const row = state.db.walletTransactions.find((w) =>
          matchesWhere(w, where)
        );
        state.db.walletTransactions = state.db.walletTransactions.filter(
          (w) => !matchesWhere(w, where)
        );
        return row;
      },
      deleteMany: async ({ where }: { where?: Record<string, unknown> }) => {
        const before = state.db.walletTransactions.length;
        state.db.walletTransactions = state.db.walletTransactions.filter(
          (w) => !matchesWhere(w, where)
        );
        return { count: before - state.db.walletTransactions.length };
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

import { GET as pingHandler } from "@/app/api/ping/route";
import { GET as getWalletHandler, POST as postWalletHandler } from "@/app/api/wallet/route";
import { DELETE as deleteWalletTxHandler } from "@/app/api/wallet/[transactionId]/route";
import { POST as resetWalletHandler } from "@/app/api/wallet/reset/route";

describe("Keep-Alive Ping & Group Shared Wallet", () => {
  const tripId = "00000000-0000-4000-8000-100000000001";
  const otherTripId = "00000000-0000-4000-8000-100000000099";
  const adminId = "00000000-0000-4000-8000-200000000001";
  const memberId = "00000000-0000-4000-8000-200000000002";
  const rahulId = "00000000-0000-4000-8000-200000000003";

  let adminToken = "";
  let memberToken = "";

  beforeEach(() => {
    state.uuidSeq = 1;
    adminToken = generateSecureToken(24);
    memberToken = generateSecureToken(24);

    state.db = {
      trips: [
        { id: tripId, name: "Welcome to Himachal Trip", isDefault: true },
        { id: otherTripId, name: "Other Trip", isDefault: false },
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
          id: memberId,
          tripId,
          displayName: "Aman",
          role: "MEMBER",
          status: "ACTIVE",
          accessTokenHash: hashToken(memberToken),
          tokenIssuedAt: new Date(),
          tokenRevokedAt: null,
        },
        {
          id: rahulId,
          tripId,
          displayName: "Rahul",
          role: "MEMBER",
          status: "ACTIVE",
          accessTokenHash: null,
          tokenIssuedAt: null,
          tokenRevokedAt: null,
        },
      ],
      walletTransactions: [
        {
          id: "other-tx",
          tripId: otherTripId,
          type: "TOP_UP",
          title: "Other pool",
          category: "Pool Deposit",
          amountPaise: 500_000,
          contributorCount: null,
          perPersonPaise: null,
          notes: null,
          createdByName: "Other",
          occurredAt: new Date(),
        },
      ],
      activities: [],
    };
  });

  it("responds quickly on /api/ping without hitting the database", async () => {
    const res = await pingHandler();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.ts).toBe("number");
  });

  it("restricts wallet top-ups, deductions, deletion, and reset to Super Admin while enforcing balance rules", async () => {
    // 1. Regular member cannot top up or deduct
    const memberTopUpRes = await postWalletHandler(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${memberToken}`,
        },
        body: JSON.stringify({
          action: "TOP_UP",
          tripId,
          title: "Fake Pool",
          mode: "PER_PERSON",
          perPersonRupees: 2000,
          contributorCount: 10,
        }),
      })
    );
    expect(memberTopUpRes.status).toBe(403);

    // 2. Super Admin selects 2 of the 3 active members (Trip Lead & Aman, excluding Rahul) @ ₹2,000 = ₹4,000
    const topUpRes = await postWalletHandler(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          action: "TOP_UP",
          tripId,
          title: "Initial Group Pool",
          mode: "PER_PERSON",
          perPersonRupees: 2000,
          participantMemberIds: [adminId, memberId],
        }),
      })
    );
    expect(topUpRes.status).toBe(201);
    const afterTopUp = await topUpRes.json();
    expect(afterTopUp.activeMemberCount).toBe(3);
    expect(afterTopUp.activeMembers).toHaveLength(3);
    expect(afterTopUp.totalAddedPaise).toBe(400_000);
    expect(afterTopUp.balancePaise).toBe(400_000);
    expect(afterTopUp.remainingPercent).toBe(100);
    expect(afterTopUp.transactions[0].contributorCount).toBe(2);
    expect(afterTopUp.transactions[0].notes).toContain("Paid by: Trip Lead, Aman");

    // 2b. Reject invalid/cross-trip contributor ID
    const badMemberRes = await postWalletHandler(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          action: "TOP_UP",
          tripId,
          title: "Invalid Pool",
          mode: "PER_PERSON",
          perPersonRupees: 2000,
          participantMemberIds: ["00000000-0000-4000-8000-999999999999"],
        }),
      })
    );
    expect(badMemberRes.status).toBe(400);

    // 3. Super Admin deducts Food (₹1,500) and Drinks (₹500)
    const foodRes = await postWalletHandler(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          action: "DEDUCT",
          tripId,
          title: "Cafe 1947 Dinner",
          category: "Food",
          amountRupees: 1500,
        }),
      })
    );
    expect(foodRes.status).toBe(201);

    const drinksRes = await postWalletHandler(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          action: "DEDUCT",
          tripId,
          title: "Water, Coffee & Drinks",
          category: "Drinks",
          amountRupees: 500,
        }),
      })
    );
    expect(drinksRes.status).toBe(201);
    const afterDrinks = await drinksRes.json();
    expect(afterDrinks.totalAddedPaise).toBe(400_000);
    expect(afterDrinks.totalSpentPaise).toBe(200_000);
    expect(afterDrinks.balancePaise).toBe(200_000);
    expect(afterDrinks.remainingPercent).toBe(50);

    // 4. Reject deducting more than ₹2,000 remaining
    const overdraftRes = await postWalletHandler(
      new NextRequest("http://localhost:3000/api/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          action: "DEDUCT",
          tripId,
          title: "Too Expensive",
          category: "Other",
          amountRupees: 2500,
        }),
      })
    );
    expect(overdraftRes.status).toBe(400);

    // 5. Regular member can view the wallet ledger cleanly
    const memberViewRes = await getWalletHandler(
      new NextRequest(`http://localhost:3000/api/wallet?tripId=${tripId}`, {
        headers: { Authorization: `Bearer ${memberToken}` },
      })
    );
    expect(memberViewRes.status).toBe(200);
    const viewed = await memberViewRes.json();
    expect(viewed.isSuperAdmin).toBe(false);
    expect(viewed.balancePaise).toBe(200_000);
    expect(viewed.transactions).toHaveLength(3);

    // 6. Regular member cannot delete or reset; Super Admin can remove an entry & reset
    const drinksTxId = afterDrinks.transactions[0].id as string;
    const memberDelete = await deleteWalletTxHandler(
      new NextRequest(
        `http://localhost:3000/api/wallet/${drinksTxId}?tripId=${tripId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${memberToken}` },
        }
      ),
      { params: Promise.resolve({ transactionId: drinksTxId }) }
    );
    expect(memberDelete.status).toBe(403);

    const adminDelete = await deleteWalletTxHandler(
      new NextRequest(
        `http://localhost:3000/api/wallet/${drinksTxId}?tripId=${tripId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      ),
      { params: Promise.resolve({ transactionId: drinksTxId }) }
    );
    expect(adminDelete.status).toBe(200);
    const afterDelete = await adminDelete.json();
    expect(afterDelete.balancePaise).toBe(250_000);

    const memberReset = await resetWalletHandler(
      new NextRequest("http://localhost:3000/api/wallet/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${memberToken}`,
        },
        body: JSON.stringify({ tripId }),
      })
    );
    expect(memberReset.status).toBe(403);

    const adminReset = await resetWalletHandler(
      new NextRequest("http://localhost:3000/api/wallet/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ tripId }),
      })
    );
    expect(adminReset.status).toBe(200);
    const resetBody = await adminReset.json();
    expect(resetBody.deletedCount).toBe(2);
    expect(resetBody.wallet.balancePaise).toBe(0);
    // Other trip wallet rows stay untouched
    expect(state.db.walletTransactions.map((w) => w.id)).toEqual(["other-tx"]);
  });
});
