import { prisma } from "@/lib/prisma";
import { AccessContext, AuthorizationError } from "@/lib/auth-guards";
import { formatInrFromPaise, rupeesToPaise } from "@/lib/expenses";

export interface WalletTransactionDTO {
  id: string;
  type: "TOP_UP" | "DEDUCTION";
  title: string;
  category: string;
  amountPaise: number;
  contributorCount: number | null;
  perPersonPaise: number | null;
  notes: string | null;
  createdByName: string;
  runningBalancePaise: number;
  occurredAt: string;
}

export interface WalletActiveMember {
  id: string;
  displayName: string;
}

export interface GroupWalletSummary {
  tripId: string;
  activeMemberCount: number;
  activeMembers: WalletActiveMember[];
  totalAddedPaise: number;
  totalSpentPaise: number;
  balancePaise: number;
  remainingPercent: number;
  transactions: WalletTransactionDTO[];
}

export async function getGroupWalletSummary(
  tripId: string
): Promise<GroupWalletSummary> {
  const [rows, activeMembers] = await Promise.all([
    prisma.walletTransaction.findMany({
      where: { tripId },
      orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }],
    }),
    prisma.tripMember.findMany({
      where: { tripId, status: "ACTIVE" },
      orderBy: [{ joinedAt: "asc" }, { displayName: "asc" }],
      select: { id: true, displayName: true },
    }),
  ]);

  let totalAddedPaise = 0;
  let totalSpentPaise = 0;
  let running = 0;

  const chronological: WalletTransactionDTO[] = rows.map((r) => {
    if (r.type === "TOP_UP") {
      totalAddedPaise += r.amountPaise;
      running += r.amountPaise;
    } else {
      totalSpentPaise += r.amountPaise;
      running -= r.amountPaise;
    }

    return {
      id: r.id,
      type: r.type,
      title: r.title,
      category: r.category,
      amountPaise: r.amountPaise,
      contributorCount: r.contributorCount,
      perPersonPaise: r.perPersonPaise,
      notes: r.notes,
      createdByName: r.createdByName,
      runningBalancePaise: running,
      occurredAt: r.occurredAt.toISOString(),
    };
  });

  const balancePaise = totalAddedPaise - totalSpentPaise;
  const remainingPercent =
    totalAddedPaise > 0
      ? Math.max(0, Math.min(100, Math.round((balancePaise / totalAddedPaise) * 100)))
      : 0;

  return {
    tripId,
    activeMemberCount: activeMembers.length,
    activeMembers,
    totalAddedPaise,
    totalSpentPaise,
    balancePaise,
    remainingPercent,
    transactions: chronological.reverse(),
  };
}

export async function topUpGroupWallet(
  ctx: AccessContext,
  input: {
    title: string;
    mode: "PER_PERSON" | "CUSTOM";
    perPersonRupees?: number;
    participantMemberIds?: string[];
    amountRupees?: number;
    notes?: string;
  }
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can add funds to the group wallet",
      403
    );
  }

  let amountPaise = 0;
  let contributorCount: number | null = null;
  let perPersonPaise: number | null = null;
  let contributorNamesNote: string | null = null;

  if (input.mode === "PER_PERSON") {
    const perPerson = input.perPersonRupees ?? 0;
    perPersonPaise = rupeesToPaise(perPerson);
    if (perPersonPaise <= 0) {
      throw new AuthorizationError(
        "Provide a valid per-person contribution amount",
        400
      );
    }

    const activeMembers = await prisma.tripMember.findMany({
      where: { tripId: ctx.trip.id, status: "ACTIVE" },
      orderBy: [{ joinedAt: "asc" }, { displayName: "asc" }],
      select: { id: true, displayName: true },
    });

    if (activeMembers.length < 1) {
      throw new AuthorizationError(
        "No active trip members found. Add trip members first or use Custom Total.",
        400
      );
    }

    const activeMap = new Map(activeMembers.map((m) => [m.id, m]));
    let selectedMembers = activeMembers;

    if (input.participantMemberIds && input.participantMemberIds.length > 0) {
      const uniqueIds = Array.from(new Set(input.participantMemberIds));
      selectedMembers = uniqueIds.map((id) => {
        const found = activeMap.get(id);
        if (!found) {
          throw new AuthorizationError(
            "Every selected contributor must be an active member of this trip",
            400
          );
        }
        return found;
      });
    }

    contributorCount = selectedMembers.length;
    amountPaise = perPersonPaise * contributorCount;
    contributorNamesNote = `Paid by: ${selectedMembers
      .map((m) => m.displayName)
      .join(", ")}`;
  } else {
    amountPaise = rupeesToPaise(input.amountRupees ?? 0);
    if (amountPaise <= 0) {
      throw new AuthorizationError(
        "Top-up amount must be greater than ₹0",
        400
      );
    }
  }

  const combinedNotes = [input.notes?.trim(), contributorNamesNote]
    .filter(Boolean)
    .join(" • ");

  const splitDetail =
    contributorCount && perPersonPaise
      ? ` (${contributorCount} × ${formatInrFromPaise(perPersonPaise)})`
      : "";

  return prisma.$transaction(async (tx) => {
    const created = await tx.walletTransaction.create({
      data: {
        tripId: ctx.trip.id,
        type: "TOP_UP",
        title: input.title.trim(),
        category: "Pool Deposit",
        amountPaise,
        contributorCount,
        perPersonPaise,
        notes: combinedNotes || null,
        createdByMemberId: ctx.member?.id ?? null,
        createdByName: ctx.actorName,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "WALLET_TOP_UP",
        description: `${ctx.actorName} added ${formatInrFromPaise(
          amountPaise
        )}${splitDetail} to Group Wallet — ${created.title}`,
      },
    });

    return created;
  });
}

export async function deductGroupWallet(
  ctx: AccessContext,
  input: {
    title: string;
    category: string;
    amountRupees: number;
    notes?: string;
  }
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can deduct usage from the group wallet",
      403
    );
  }

  const amountPaise = rupeesToPaise(input.amountRupees);
  if (amountPaise <= 0) {
    throw new AuthorizationError("Usage amount must be greater than ₹0", 400);
  }

  return prisma.$transaction(async (tx) => {
    const rows = await tx.walletTransaction.findMany({
      where: { tripId: ctx.trip.id },
      select: { type: true, amountPaise: true },
    });

    const currentBalancePaise = rows.reduce(
      (sum, row) =>
        row.type === "TOP_UP" ? sum + row.amountPaise : sum - row.amountPaise,
      0
    );

    if (amountPaise > currentBalancePaise) {
      throw new AuthorizationError(
        `Insufficient wallet balance (${formatInrFromPaise(
          Math.max(0, currentBalancePaise)
        )} remaining). Add funds to the wallet first.`,
        400
      );
    }

    const created = await tx.walletTransaction.create({
      data: {
        tripId: ctx.trip.id,
        type: "DEDUCTION",
        title: input.title.trim(),
        category: input.category.trim() || "Food",
        amountPaise,
        notes: input.notes?.trim() || null,
        createdByMemberId: ctx.member?.id ?? null,
        createdByName: ctx.actorName,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "WALLET_DEDUCTED",
        description: `${ctx.actorName} deducted ${formatInrFromPaise(
          amountPaise
        )} from Group Wallet for ${created.title} (${created.category})`,
      },
    });

    return created;
  });
}

export async function deleteWalletTransaction(
  ctx: AccessContext,
  transactionId: string
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can remove wallet entries",
      403
    );
  }

  const existing = await prisma.walletTransaction.findUnique({
    where: { id: transactionId },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Wallet entry not found in this trip", 404);
  }

  await prisma.$transaction(async (tx) => {
    await tx.walletTransaction.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "WALLET_ENTRY_DELETED",
        description: `${ctx.actorName} removed wallet entry "${existing.title}" (${formatInrFromPaise(
          existing.amountPaise
        )})`,
      },
    });
  });

  return existing;
}

export async function resetGroupWallet(ctx: AccessContext) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can reset the group wallet",
      403
    );
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.walletTransaction.deleteMany({
      where: { tripId: ctx.trip.id },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "WALLET_RESET",
        description: `${ctx.actorName} reset the Group Wallet ledger`,
      },
    });

    return { deletedCount: deleted.count };
  });
}
