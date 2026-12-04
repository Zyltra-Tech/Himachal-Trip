import { prisma } from "@/lib/prisma";
import { AccessContext, AuthorizationError } from "@/lib/auth-guards";
import {
  computeExpenseBalances,
  formatInrFromPaise,
  rupeesToPaise,
  splitEqualPaise,
} from "@/lib/expenses";

export async function getTripExpenseLedger(tripId: string) {
  const [members, expenses, settlements] = await Promise.all([
    prisma.tripMember.findMany({
      where: { tripId },
      orderBy: [{ status: "asc" }, { joinedAt: "asc" }],
    }),
    prisma.expense.findMany({
      where: { tripId },
      include: {
        paidByMember: { select: { id: true, displayName: true } },
        shares: {
          include: {
            member: { select: { id: true, displayName: true } },
          },
        },
      },
      orderBy: [{ incurredAt: "desc" }, { createdAt: "desc" }],
    }),
    prisma.expenseSettlement.findMany({
      where: { tripId },
      include: {
        fromMember: { select: { id: true, displayName: true } },
        toMember: { select: { id: true, displayName: true } },
      },
      orderBy: [{ settledAt: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const summary = computeExpenseBalances(
    members.map((m) => ({
      id: m.id,
      name: m.displayName,
      contactNote: m.contactNote,
      status: m.status,
    })),
    expenses.map((e) => ({
      id: e.id,
      amountPaise: e.amountPaise,
      paidByMemberId: e.paidByMemberId,
      shares: e.shares.map((s) => ({
        memberId: s.memberId,
        sharePaise: s.sharePaise,
      })),
    })),
    settlements.map((s) => ({
      id: s.id,
      fromMemberId: s.fromMemberId,
      toMemberId: s.toMemberId,
      amountPaise: s.amountPaise,
    }))
  );

  return {
    activeMembers: members
      .filter((m) => m.status === "ACTIVE")
      .map((m) => ({
        id: m.id,
        name: m.displayName,
        contactNote: m.contactNote,
      })),
    totalSpendPaise: summary.totalSpendPaise,
    balances: summary.balances,
    simplifiedDebts: summary.simplifiedDebts,
    expenses: expenses.map((e) => ({
      id: e.id,
      title: e.title,
      category: e.category,
      amountPaise: e.amountPaise,
      splitMode: e.splitMode,
      paidByMemberId: e.paidByMemberId,
      paidByName: e.paidByMember.displayName,
      createdByMemberId: e.createdByMemberId,
      notes: e.notes,
      incurredAt: e.incurredAt.toISOString(),
      shares: e.shares.map((s) => ({
        memberId: s.memberId,
        memberName: s.member.displayName,
        sharePaise: s.sharePaise,
      })),
    })),
    settlements: settlements.map((s) => ({
      id: s.id,
      fromMemberId: s.fromMemberId,
      fromName: s.fromMember.displayName,
      toMemberId: s.toMemberId,
      toName: s.toMember.displayName,
      amountPaise: s.amountPaise,
      note: s.note,
      settledAt: s.settledAt.toISOString(),
    })),
  };
}

export async function createTripExpense(
  ctx: AccessContext,
  input: {
    title: string;
    category: string;
    amountRupees: number;
    paidByMemberId: string;
    splitMode: "EQUAL" | "EXACT";
    participantMemberIds?: string[];
    exactShares?: Array<{ memberId: string; amountRupees: number }>;
    notes?: string;
  }
) {
  const totalPaise = rupeesToPaise(input.amountRupees);
  if (totalPaise <= 0) {
    throw new AuthorizationError("Expense amount must be greater than ₹0", 400);
  }

  const activeMembers = await prisma.tripMember.findMany({
    where: { tripId: ctx.trip.id, status: "ACTIVE" },
    select: { id: true, displayName: true },
  });
  const activeMap = new Map(activeMembers.map((m) => [m.id, m]));

  const payer = activeMap.get(input.paidByMemberId);
  if (!payer) {
    throw new AuthorizationError(
      "Payer must be an active member of this trip",
      400
    );
  }

  let computedShares: Array<{ memberId: string; sharePaise: number }> = [];

  if (input.splitMode === "EXACT") {
    const rawShares = input.exactShares ?? [];
    if (rawShares.length === 0) {
      throw new AuthorizationError(
        "Provide split amounts for at least one member",
        400
      );
    }

    const seen = new Set<string>();
    let sumPaise = 0;
    for (const s of rawShares) {
      if (!activeMap.has(s.memberId)) {
        throw new AuthorizationError(
          "Every split participant must belong to this trip",
          400
        );
      }
      if (seen.has(s.memberId)) {
        throw new AuthorizationError("Duplicate member in split list", 400);
      }
      seen.add(s.memberId);
      const paise = rupeesToPaise(s.amountRupees);
      if (paise > 0) {
        computedShares.push({ memberId: s.memberId, sharePaise: paise });
        sumPaise += paise;
      }
    }

    if (sumPaise !== totalPaise) {
      throw new AuthorizationError(
        `Split shares (${formatInrFromPaise(
          sumPaise
        )}) must equal total expense (${formatInrFromPaise(totalPaise)})`,
        400
      );
    }
  } else {
    const uniqueParticipants = Array.from(
      new Set(input.participantMemberIds ?? [])
    );
    if (uniqueParticipants.length === 0) {
      throw new AuthorizationError(
        "Select at least one traveler to split with",
        400
      );
    }
    for (const memberId of uniqueParticipants) {
      if (!activeMap.has(memberId)) {
        throw new AuthorizationError(
          "Every split participant must belong to this trip",
          400
        );
      }
    }

    const splitAmounts = splitEqualPaise(totalPaise, uniqueParticipants.length);
    computedShares = uniqueParticipants.map((memberId, idx) => ({
      memberId,
      sharePaise: splitAmounts[idx],
    }));
  }

  return prisma.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        tripId: ctx.trip.id,
        title: input.title.trim(),
        category: input.category.trim() || "General",
        amountPaise: totalPaise,
        splitMode: input.splitMode,
        paidByMemberId: payer.id,
        createdByMemberId: ctx.member?.id ?? null,
        notes: input.notes?.trim() || null,
      },
    });

    await tx.expenseShare.createMany({
      data: computedShares.map((s) => ({
        tripId: ctx.trip.id,
        expenseId: expense.id,
        memberId: s.memberId,
        sharePaise: s.sharePaise,
      })),
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "EXPENSE_CREATED",
        description: `${payer.displayName} paid ${formatInrFromPaise(
          totalPaise
        )} for ${expense.title}`,
      },
    });

    return { expense, payerName: payer.displayName };
  });
}

export async function deleteTripExpense(ctx: AccessContext, expenseId: string) {
  const existing = await prisma.expense.findUnique({
    where: { id: expenseId },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Expense not found in this trip", 404);
  }

  const canDelete =
    ctx.isSuperAdmin ||
    (ctx.member &&
      (existing.createdByMemberId === ctx.member.id ||
        existing.paidByMemberId === ctx.member.id));

  if (!canDelete) {
    throw new AuthorizationError(
      "Only the Super Admin, expense creator, or payer can remove this expense",
      403
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.expense.delete({ where: { id: expenseId } });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "EXPENSE_DELETED",
        description: `${ctx.actorName} removed expense ${existing.title} (${formatInrFromPaise(
          existing.amountPaise
        )})`,
      },
    });

    return existing;
  });
}

export async function settleTripDebt(
  ctx: AccessContext,
  input: {
    fromMemberId: string;
    toMemberId: string;
    amountRupees: number;
    note?: string;
  }
) {
  if (input.fromMemberId === input.toMemberId) {
    throw new AuthorizationError("Cannot settle a balance with yourself", 400);
  }

  const amountPaise = rupeesToPaise(input.amountRupees);
  if (amountPaise <= 0) {
    throw new AuthorizationError("Settlement amount must be positive", 400);
  }

  const [fromMember, toMember] = await Promise.all([
    prisma.tripMember.findUnique({ where: { id: input.fromMemberId } }),
    prisma.tripMember.findUnique({ where: { id: input.toMemberId } }),
  ]);

  if (
    !fromMember ||
    fromMember.tripId !== ctx.trip.id ||
    !toMember ||
    toMember.tripId !== ctx.trip.id
  ) {
    throw new AuthorizationError("Members not found in this trip", 404);
  }

  const canSettle =
    ctx.isSuperAdmin ||
    (ctx.member &&
      (ctx.member.id === fromMember.id || ctx.member.id === toMember.id));

  if (!canSettle) {
    throw new AuthorizationError(
      "Only the Super Admin or involved members can mark this payment settled",
      403
    );
  }

  return prisma.$transaction(async (tx) => {
    const settlement = await tx.expenseSettlement.create({
      data: {
        tripId: ctx.trip.id,
        fromMemberId: fromMember.id,
        toMemberId: toMember.id,
        amountPaise,
        note: input.note?.trim() || null,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "EXPENSE_SETTLED",
        description: `${fromMember.displayName} settled ${formatInrFromPaise(
          amountPaise
        )} with ${toMember.displayName}`,
      },
    });

    return settlement;
  });
}

export async function resetAllTripExpenses(ctx: AccessContext) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can reset all trip expenses",
      403
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.expenseShare.deleteMany({ where: { tripId: ctx.trip.id } });
    const deletedExpenses = await tx.expense.deleteMany({
      where: { tripId: ctx.trip.id },
    });
    const deletedSettlements = await tx.expenseSettlement.deleteMany({
      where: { tripId: ctx.trip.id },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "EXPENSE_RESET",
        description: `${ctx.actorName} cleared all trip expenses and settlements`,
      },
    });

    return {
      deletedExpenseCount: deletedExpenses.count,
      deletedSettlementCount: deletedSettlements.count,
    };
  });
}
