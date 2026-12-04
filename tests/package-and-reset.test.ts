import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

interface DbState {
  trips: Array<Record<string, unknown>>;
  tripMembers: Array<Record<string, unknown>>;
  packageInstallments: Array<Record<string, unknown>>;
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
      packageInstallments: [],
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
    },
    packageInstallment: {
      count: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.packageInstallments.filter((i) => matchesWhere(i, where))
          .length,
      createMany: async ({
        data,
      }: {
        data: Array<Record<string, unknown>>;
      }) => {
        for (const item of data) {
          const exists = state.db.packageInstallments.some(
            (row) =>
              row.tripId === item.tripId && row.stepNumber === item.stepNumber
          );
          if (!exists) {
            state.db.packageInstallments.push({
              id: nextUuid(),
              createdAt: new Date(),
              updatedAt: new Date(),
              ...item,
            });
          }
        }
        return { count: data.length };
      },
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.db.packageInstallments
          .filter((i) => matchesWhere(i, where))
          .sort((a, b) => Number(a.stepNumber) - Number(b.stepNumber)),
      findUnique: async ({ where }: { where: Record<string, unknown> }) =>
        state.db.packageInstallments.find((i) => matchesWhere(i, where)) ??
        null,
      update: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => {
        const idx = state.db.packageInstallments.findIndex((i) =>
          matchesWhere(i, where)
        );
        if (idx === -1) throw new Error("PackageInstallment not found");
        const updated = {
          ...state.db.packageInstallments[idx],
          ...data,
          updatedAt: new Date(),
        };
        state.db.packageInstallments[idx] = updated;
        return updated;
      },
    },
    expenseShare: {
      deleteMany: async ({ where }: { where?: Record<string, unknown> }) => {
        const before = state.db.expenseShares.length;
        state.db.expenseShares = state.db.expenseShares.filter(
          (s) => !matchesWhere(s, where)
        );
        return { count: before - state.db.expenseShares.length };
      },
    },
    expense: {
      deleteMany: async ({ where }: { where?: Record<string, unknown> }) => {
        const before = state.db.expenses.length;
        state.db.expenses = state.db.expenses.filter(
          (e) => !matchesWhere(e, where)
        );
        return { count: before - state.db.expenses.length };
      },
    },
    expenseSettlement: {
      deleteMany: async ({ where }: { where?: Record<string, unknown> }) => {
        const before = state.db.expenseSettlements.length;
        state.db.expenseSettlements = state.db.expenseSettlements.filter(
          (s) => !matchesWhere(s, where)
        );
        return { count: before - state.db.expenseSettlements.length };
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

import { GET as getPackageHandler, PATCH as patchPackageHandler } from "@/app/api/package/route";
import { POST as resetExpensesHandler } from "@/app/api/expenses/reset/route";
import { generateSecureToken, hashToken } from "@/lib/crypto";

describe("Package Price Tracker & Super Admin Expense Reset", () => {
  const tripId = "00000000-0000-4000-8000-100000000001";
  const otherTripId = "00000000-0000-4000-8000-100000000099";

  const adminMemberId = "00000000-0000-4000-8000-200000000001";
  const regularMemberId = "00000000-0000-4000-8000-200000000002";

  const adminToken = generateSecureToken(24);
  const memberToken = generateSecureToken(24);

  beforeEach(() => {
    state.uuidSeq = 1;
    state.db = {
      trips: [
        {
          id: tripId,
          title: "Welcome to Himachal Trip",
          subtitle: "Shimla • Manali • Kasol • Atal Tunnel • Sissu",
          seasonLabel: "Winter Expedition",
          isDefault: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: otherTripId,
          title: "Other Trip",
          subtitle: "Test",
          seasonLabel: "Summer",
          isDefault: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      tripMembers: [
        {
          id: adminMemberId,
          tripId,
          displayName: "Trip Lead",
          role: "SUPER_ADMIN",
          status: "ACTIVE",
          phone: "919876543210",
          accessTokenHash: hashToken(adminToken),
          tokenRevokedAt: null,
          tokenIssuedAt: new Date(),
        },
        {
          id: regularMemberId,
          tripId,
          displayName: "Aman",
          role: "MEMBER",
          status: "ACTIVE",
          phone: "919876543211",
          accessTokenHash: hashToken(memberToken),
          tokenRevokedAt: null,
          tokenIssuedAt: new Date(),
        },
      ],
      packageInstallments: [],
      expenses: [
        { id: "exp-1", tripId, title: "Cab advance", amountPaise: 300000 },
        { id: "exp-2", tripId, title: "Dinner", amountPaise: 150000 },
        { id: "exp-other", tripId: otherTripId, title: "Other", amountPaise: 50000 },
      ],
      expenseShares: [
        { id: "sh-1", tripId, expenseId: "exp-1", memberId: adminMemberId, sharePaise: 150000 },
        { id: "sh-2", tripId, expenseId: "exp-1", memberId: regularMemberId, sharePaise: 150000 },
        { id: "sh-other", tripId: otherTripId, expenseId: "exp-other", memberId: regularMemberId, sharePaise: 50000 },
      ],
      expenseSettlements: [
        {
          id: "set-1",
          tripId,
          fromMemberId: regularMemberId,
          toMemberId: adminMemberId,
          amountPaise: 50000,
        },
        {
          id: "set-other",
          tripId: otherTripId,
          fromMemberId: regularMemberId,
          toMemberId: adminMemberId,
          amountPaise: 25000,
        },
      ],
      activities: [],
    };
  });

  it("seeds the 4 default Himachal package installments totaling ₹15,000 (1st & 2nd DONE, 3rd & 4th Pending)", async () => {
    const req = new NextRequest("http://localhost:3000/api/package");
    const res = await getPackageHandler(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.tripId).toBe(tripId);
    expect(body.totalRupees).toBe(15000);
    expect(body.paidRupees).toBe(4500);
    expect(body.remainingRupees).toBe(10500);
    expect(body.paidPercentage).toBe(30);
    expect(body.installments).toHaveLength(4);

    expect(body.installments[0]).toMatchObject({
      stepNumber: 1,
      label: "1st Installment",
      percentage: 15,
      amountRupees: 2250,
      isPaid: true,
    });
    expect(body.installments[1]).toMatchObject({
      stepNumber: 2,
      label: "2nd Installment",
      percentage: 15,
      amountRupees: 2250,
      isPaid: true,
    });
    expect(body.installments[2]).toMatchObject({
      stepNumber: 3,
      label: "3rd Installment",
      percentage: 40,
      amountRupees: 6000,
      isPaid: false,
    });
    expect(body.installments[3]).toMatchObject({
      stepNumber: 4,
      label: "4th Installment",
      percentage: 30,
      amountRupees: 4500,
      isPaid: false,
    });
  });

  it("rejects non-admin package updates and lets Super Admin mark 3rd & 4th installments as Done", async () => {
    const initialRes = await getPackageHandler(
      new NextRequest("http://localhost:3000/api/package")
    );
    const initial = await initialRes.json();
    const thirdId = initial.installments[2].id as string;
    const fourthId = initial.installments[3].id as string;

    const unauthRes = await patchPackageHandler(
      new NextRequest("http://localhost:3000/api/package", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installmentId: thirdId, isPaid: true }),
      })
    );
    expect(unauthRes.status).toBe(401);

    const memberRes = await patchPackageHandler(
      new NextRequest("http://localhost:3000/api/package", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${memberToken}`,
        },
        body: JSON.stringify({ installmentId: thirdId, isPaid: true }),
      })
    );
    expect(memberRes.status).toBe(403);

    const markThirdRes = await patchPackageHandler(
      new NextRequest("http://localhost:3000/api/package", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ installmentId: thirdId, isPaid: true }),
      })
    );
    expect(markThirdRes.status).toBe(200);
    const afterThird = await markThirdRes.json();
    expect(afterThird.paidRupees).toBe(10500);
    expect(afterThird.remainingRupees).toBe(4500);
    expect(afterThird.paidPercentage).toBe(70);

    const markFourthRes = await patchPackageHandler(
      new NextRequest("http://localhost:3000/api/package", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ installmentId: fourthId, isPaid: true }),
      })
    );
    expect(markFourthRes.status).toBe(200);
    const afterFourth = await markFourthRes.json();
    expect(afterFourth.paidRupees).toBe(15000);
    expect(afterFourth.remainingRupees).toBe(0);
    expect(afterFourth.paidPercentage).toBe(100);
    expect(state.db.activities).toHaveLength(2);
  });

  it("rejects non-admin expense reset and lets Super Admin clear only the active trip expenses", async () => {
    const unauthRes = await resetExpensesHandler(
      new NextRequest("http://localhost:3000/api/expenses/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    expect(unauthRes.status).toBe(401);

    const memberRes = await resetExpensesHandler(
      new NextRequest("http://localhost:3000/api/expenses/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${memberToken}`,
        },
        body: JSON.stringify({}),
      })
    );
    expect(memberRes.status).toBe(403);

    const adminRes = await resetExpensesHandler(
      new NextRequest("http://localhost:3000/api/expenses/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ tripId }),
      })
    );
    expect(adminRes.status).toBe(200);

    const body = await adminRes.json();
    expect(body).toEqual({
      reset: true,
      deletedExpenseCount: 2,
      deletedSettlementCount: 1,
    });

    // Active trip expenses, shares, and settlements are wiped; other trip rows stay intact
    expect(state.db.expenses.map((e) => e.id)).toEqual(["exp-other"]);
    expect(state.db.expenseShares.map((s) => s.id)).toEqual(["sh-other"]);
    expect(state.db.expenseSettlements.map((s) => s.id)).toEqual(["set-other"]);
    expect(state.db.activities).toHaveLength(1);
    expect(state.db.activities[0]).toMatchObject({
      tripId,
      action: "EXPENSE_RESET",
    });
  });
});
