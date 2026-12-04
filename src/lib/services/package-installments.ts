import { prisma } from "@/lib/prisma";
import { AccessContext, AuthorizationError } from "@/lib/auth-guards";

export const DEFAULT_PACKAGE_INSTALLMENTS = [
  {
    stepNumber: 1,
    label: "1st Installment",
    percentage: 15,
    amountRupees: 2250,
    isPaid: true,
  },
  {
    stepNumber: 2,
    label: "2nd Installment",
    percentage: 15,
    amountRupees: 2250,
    isPaid: true,
  },
  {
    stepNumber: 3,
    label: "3rd Installment",
    percentage: 40,
    amountRupees: 6000,
    isPaid: false,
  },
  {
    stepNumber: 4,
    label: "4th Installment",
    percentage: 30,
    amountRupees: 4500,
    isPaid: false,
  },
] as const;

export interface PackageInstallmentDTO {
  id: string;
  stepNumber: number;
  label: string;
  percentage: number;
  amountRupees: number;
  isPaid: boolean;
  paidAt: string | null;
}

export interface PackageTrackerSummary {
  tripId: string;
  totalRupees: number;
  paidRupees: number;
  remainingRupees: number;
  paidPercentage: number;
  installments: PackageInstallmentDTO[];
}

export async function ensurePackageInstallmentsForTrip(tripId: string) {
  const existingCount = await prisma.packageInstallment.count({
    where: { tripId },
  });
  if (existingCount > 0) return;

  await prisma.packageInstallment.createMany({
    data: DEFAULT_PACKAGE_INSTALLMENTS.map((inst) => ({
      tripId,
      stepNumber: inst.stepNumber,
      label: inst.label,
      percentage: inst.percentage,
      amountRupees: inst.amountRupees,
      isPaid: inst.isPaid,
      paidAt: inst.isPaid ? new Date() : null,
    })),
    skipDuplicates: true,
  });
}

export async function getPackageTrackerSummary(
  tripId: string
): Promise<PackageTrackerSummary> {
  await ensurePackageInstallmentsForTrip(tripId);

  const rows = await prisma.packageInstallment.findMany({
    where: { tripId },
    orderBy: { stepNumber: "asc" },
  });

  const totalRupees = rows.reduce((sum, r) => sum + r.amountRupees, 0);
  const paidRupees = rows.reduce(
    (sum, r) => sum + (r.isPaid ? r.amountRupees : 0),
    0
  );
  const remainingRupees = Math.max(0, totalRupees - paidRupees);
  const paidPercentage =
    totalRupees > 0 ? Math.round((paidRupees / totalRupees) * 100) : 0;

  return {
    tripId,
    totalRupees,
    paidRupees,
    remainingRupees,
    paidPercentage,
    installments: rows.map((r) => ({
      id: r.id,
      stepNumber: r.stepNumber,
      label: r.label,
      percentage: r.percentage,
      amountRupees: r.amountRupees,
      isPaid: r.isPaid,
      paidAt: r.paidAt ? r.paidAt.toISOString() : null,
    })),
  };
}

export async function updatePackageInstallmentStatus(
  ctx: AccessContext,
  input: { installmentId: string; isPaid: boolean }
) {
  if (!ctx.isSuperAdmin) {
    throw new AuthorizationError(
      "Only Super Admins can update package installment status",
      403
    );
  }

  const existing = await prisma.packageInstallment.findUnique({
    where: { id: input.installmentId },
  });

  if (!existing || existing.tripId !== ctx.trip.id) {
    throw new AuthorizationError("Installment not found in this trip", 404);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.packageInstallment.update({
      where: { id: existing.id },
      data: {
        isPaid: input.isPaid,
        paidAt: input.isPaid ? new Date() : null,
      },
    });

    await tx.activityLog.create({
      data: {
        tripId: ctx.trip.id,
        actorMemberId: ctx.member?.id ?? null,
        actorName: ctx.actorName,
        action: "PACKAGE_INSTALLMENT_UPDATED",
        description: `${ctx.actorName} marked ${updated.label} (₹${updated.amountRupees.toLocaleString(
          "en-IN"
        )}) as ${input.isPaid ? "DONE" : "Pending"}`,
      },
    });

    return updated;
  });
}
