import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  buildPaymentWhatsAppUrl,
  computeExpenseBalances,
  formatInrFromPaise,
  splitEqualPaise,
} from "@/lib/expenses";

interface DbState {
  trips: Array<Record<string, unknown>>;
  tripMembers: Array<Record<string, unknown>>;
  expenses: Array<Record<string, unknown>>;
  expenseShares: Array<Record<string, unknown>>;
  expenseSettlements: Array<Record<string, unknown>>;
  activities: Array<Record<string, unknown>>;
}

const { state, prismaMock } = vi.hoisted(() => {
  const state: {
    db: DbState;
    uuidSeq: number;
  } = {
    db: {
      trips: [],
      tripMembers: [],
      expenses: [],
      expenseShares: [],
      expenseSettlements: [],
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
    },
    expense: {
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.expenses.find((e) => matchesWhere(e, where)) ?? null,
      findMany: async ({ where }: { where?: Record<string, unknown> }) => {
        const rows = state.db.expenses.filter((e) => matchesWhere(e, where));
        return rows.map((e) => ({
          ...e,
          paidByMember: state.db.tripMembers.find(
            (m) => m.id === e.paidByMemberId
          ),
          shares: state.db.expenseShares
            .filter((s) => s.expenseId === e.id)
            .map((s) => ({
              ...s,
              member: state.db.tripMembers.find((m) => m.id === s.memberId),
            })),
        }));
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row: Record<string, unknown> = {
          id: nextUuid(),
          incurredAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        state.db.expenses.push(row);
        return row;
      },
      delete: async ({ where }: { where: Record<string, unknown> }) => {
        const row = state.db.expenses.find((e) => matchesWhere(e, where));
        state.db.expenses = state.db.expenses.filter(
          (e) => !matchesWhere(e, where)
        );
        state.db.expenseShares = state.db.expenseShares.filter(
          (s) => s.expenseId !== row?.id
        );
        return row;
      },
    },
    expenseShare: {
      createMany: async ({
        data,
      }: {
        data: Array<Record<string, unknown>>;
      }) => {
        for (const d of data) {
          state.db.expenseShares.push({
            id: nextUuid(),
            createdAt: new Date(),
            ...d,
          });
        }
        return { count: data.length };
      },
    },
    expenseSettlement: {
      findMany: async ({ where }: { where?: Record<string, unknown> }) => {
        const rows = state.db.expenseSettlements.filter((s) =>
          matchesWhere(s, where)
        );
        return rows.map((s) => ({
          ...s,
          fromMember: state.db.tripMembers.find(
            (m) => m.id === s.fromMemberId
          ),
          toMember: state.db.tripMembers.find((m) => m.id === s.toMemberId),
        }));
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row: Record<string, unknown> = {
          id: nextUuid(),
          settledAt: new Date(),
          createdAt: new Date(),
          ...data,
        };
        state.db.expenseSettlements.push(row);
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

import {
  GET as getExpensesHandler,
  POST as createExpenseHandler,
} from "@/app/api/expenses/route";
import { DELETE as deleteExpenseHandler } from "@/app/api/expenses/[expenseId]/route";
import { POST as settleExpenseHandler } from "@/app/api/expenses/settle/route";
import { generateSecureToken, hashToken } from "@/lib/crypto";

describe("Splitwise Expenses, Debt Simplification & WhatsApp Reminders", () => {
  const tripId = "00000000-0000-4000-8000-100000000001";
  const otherTripId = "00000000-0000-4000-8000-100000000002";

  const adminId = "00000000-0000-4000-8000-200000000000";
  const rahulId = "00000000-0000-4000-8000-200000000001";
  const amanId = "00000000-0000-4000-8000-200000000002";
  const priyaId = "00000000-0000-4000-8000-200000000003";
  const intruderId = "00000000-0000-4000-8000-200000000099";

  let adminToken = "";
  let rahulToken = "";
  let amanToken = "";
  let priyaToken = "";

  beforeEach(() => {
    adminToken = generateSecureToken(32);
    rahulToken = generateSecureToken(32);
    amanToken = generateSecureToken(32);
    priyaToken = generateSecureToken(32);

    state.db = {
      trips: [
        {
          id: tripId,
          name: "Welcome to Himachal Trip",
          slug: "welcome-to-himachal-trip",
          isDefault: true,
        },
        {
          id: otherTripId,
          name: "Other Trip",
          slug: "other-trip",
          isDefault: false,
        },
      ],
      tripMembers: [
        {
          id: adminId,
          tripId,
          displayName: "Trip Lead",
          contactNote: "9800000000",
          role: "SUPER_ADMIN",
          status: "ACTIVE",
          accessTokenHash: hashToken(adminToken),
          tokenIssuedAt: new Date(),
          tokenRevokedAt: null,
        },
        {
          id: rahulId,
          tripId,
          displayName: "Rahul",
          contactNote: "9876543210",
          role: "MEMBER",
          status: "ACTIVE",
          accessTokenHash: hashToken(rahulToken),
          tokenIssuedAt: new Date(),
          tokenRevokedAt: null,
        },
        {
          id: amanId,
          tripId,
          displayName: "Aman",
          contactNote: "+91 91234 56789",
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
          contactNote: null,
          role: "MEMBER",
          status: "ACTIVE",
          accessTokenHash: hashToken(priyaToken),
          tokenIssuedAt: new Date(),
          tokenRevokedAt: null,
        },
        {
          id: intruderId,
          tripId: otherTripId,
          displayName: "Vikram",
          contactNote: null,
          role: "MEMBER",
          status: "ACTIVE",
          accessTokenHash: hashToken(generateSecureToken(32)),
          tokenIssuedAt: new Date(),
          tokenRevokedAt: null,
        },
      ],
      expenses: [],
      expenseShares: [],
      expenseSettlements: [],
      activities: [],
    };
  });

  it("splits integer paise without losing a single paisa and simplifies multi-member debts", () => {
    const shares = splitEqualPaise(10000, 3); // ₹100 / 3
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(formatInrFromPaise(125000)).toBe("₹1,250");
    expect(formatInrFromPaise(3334)).toBe("₹33.34");

    const result = computeExpenseBalances(
      [
        { id: "r", name: "Rahul", status: "ACTIVE" },
        { id: "a", name: "Aman", status: "ACTIVE" },
        { id: "p", name: "Priya", status: "ACTIVE" },
      ],
      [
        // Rahul paid ₹3,000 split equally among Rahul, Aman, Priya (₹1,000 each)
        {
          id: "e1",
          amountPaise: 300_000,
          paidByMemberId: "r",
          shares: [
            { memberId: "r", sharePaise: 100_000 },
            { memberId: "a", sharePaise: 100_000 },
            { memberId: "p", sharePaise: 100_000 },
          ],
        },
        // Aman paid ₹600 split between Aman & Priya (₹300 each)
        {
          id: "e2",
          amountPaise: 60_000,
          paidByMemberId: "a",
          shares: [
            { memberId: "a", sharePaise: 30_000 },
            { memberId: "p", sharePaise: 30_000 },
          ],
        },
      ],
      []
    );

    // Net: Rahul +2000, Aman -700, Priya -1300
    expect(result.totalSpendPaise).toBe(360_000);
    expect(result.simplifiedDebts).toHaveLength(2);
    expect(result.simplifiedDebts[0]).toMatchObject({
      fromName: "Priya",
      toName: "Rahul",
      amountPaise: 130_000,
    });
    expect(result.simplifiedDebts[1]).toMatchObject({
      fromName: "Aman",
      toName: "Rahul",
      amountPaise: 70_000,
    });
  });

  it("generates WhatsApp payment reminder URLs with or without direct phone numbers", () => {
    const withPhone = buildPaymentWhatsAppUrl({
      fromName: "Aman",
      toName: "Rahul",
      fromContactNote: "+91 91234 56789",
      amountPaise: 125_000,
      tripName: "Welcome to Himachal Trip",
    });
    expect(withPhone).toContain("https://wa.me/919123456789?text=");
    expect(decodeURIComponent(withPhone)).toContain("₹1,250");
    expect(decodeURIComponent(withPhone)).toContain("Rahul");

    const withoutPhone = buildPaymentWhatsAppUrl({
      fromName: "Priya",
      toName: "Rahul",
      fromContactNote: null,
      amountPaise: 50_000,
      tripName: "Welcome to Himachal Trip",
    });
    expect(withoutPhone.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(withoutPhone)).toContain("₹500");
  });

  it("restricts expense creation, deletion, and settlement to Super Admin while enforcing split validation", async () => {
    // 0. Regular member cannot add expenses (prevents fake splits)
    const memberCreateRes = await createExpenseHandler(
      new NextRequest("http://localhost:3000/api/expenses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${rahulToken}`,
        },
        body: JSON.stringify({
          tripId,
          title: "Fake Split",
          category: "Transport",
          amountRupees: 3000,
          paidByMemberId: rahulId,
          splitMode: "EQUAL",
          participantMemberIds: [rahulId, amanId, priyaId],
        }),
      })
    );
    expect(memberCreateRes.status).toBe(403);

    // 1. Super Admin logs ₹3,000 paid by Rahul, split between Rahul, Aman, Priya
    const createRes = await createExpenseHandler(
      new NextRequest("http://localhost:3000/api/expenses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          tripId,
          title: "Atal Tunnel Cab",
          category: "Transport",
          amountRupees: 3000,
          paidByMemberId: rahulId,
          splitMode: "EQUAL",
          participantMemberIds: [rahulId, amanId, priyaId],
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const { expense } = await createRes.json();

    // 2. Reject cross-trip participant IDs
    const crossRes = await createExpenseHandler(
      new NextRequest("http://localhost:3000/api/expenses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          tripId,
          title: "Cross Trip",
          category: "Food",
          amountRupees: 500,
          paidByMemberId: rahulId,
          splitMode: "EQUAL",
          participantMemberIds: [intruderId],
        }),
      })
    );
    expect(crossRes.status).toBe(400);

    // 3. Reject mismatched exact shares
    const badExactRes = await createExpenseHandler(
      new NextRequest("http://localhost:3000/api/expenses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          tripId,
          title: "Bad Split",
          category: "Food",
          amountRupees: 1000,
          paidByMemberId: rahulId,
          splitMode: "EXACT",
          exactShares: [
            { memberId: amanId, amountRupees: 400 },
            { memberId: priyaId, amountRupees: 400 },
          ],
        }),
      })
    );
    expect(badExactRes.status).toBe(400);

    // 4. Regular member (even payer Rahul or Priya) cannot delete an expense
    const priyaDelete = await deleteExpenseHandler(
      new NextRequest(
        `http://localhost:3000/api/expenses/${expense.id}?tripId=${tripId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${priyaToken}` },
        }
      ),
      { params: Promise.resolve({ expenseId: expense.id }) }
    );
    expect(priyaDelete.status).toBe(403);

    const rahulDelete = await deleteExpenseHandler(
      new NextRequest(
        `http://localhost:3000/api/expenses/${expense.id}?tripId=${tripId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${rahulToken}` },
        }
      ),
      { params: Promise.resolve({ expenseId: expense.id }) }
    );
    expect(rahulDelete.status).toBe(403);

    // 5. Regular member cannot mark their own debt settled
    const memberSettleRes = await settleExpenseHandler(
      new NextRequest("http://localhost:3000/api/expenses/settle", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${amanToken}`,
        },
        body: JSON.stringify({
          tripId,
          fromMemberId: amanId,
          toMemberId: rahulId,
          amountRupees: 1000,
          note: "Self marked",
        }),
      })
    );
    expect(memberSettleRes.status).toBe(403);

    // 6. Super Admin marks Aman settled ₹1,000 with Rahul -> only Priya's ₹1,000 debt remains
    const settleRes = await settleExpenseHandler(
      new NextRequest("http://localhost:3000/api/expenses/settle", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          tripId,
          fromMemberId: amanId,
          toMemberId: rahulId,
          amountRupees: 1000,
          note: "Paid via UPI",
        }),
      })
    );
    expect(settleRes.status).toBe(201);

    const ledgerRes = await getExpensesHandler(
      new NextRequest(`http://localhost:3000/api/expenses?tripId=${tripId}`, {
        headers: { Authorization: `Bearer ${rahulToken}` },
      })
    );
    const ledger = await ledgerRes.json();
    expect(ledger.simplifiedDebts).toHaveLength(1);
    expect(ledger.simplifiedDebts[0]).toMatchObject({
      fromMemberId: priyaId,
      toMemberId: rahulId,
      amountPaise: 100_000,
    });
  });
});
