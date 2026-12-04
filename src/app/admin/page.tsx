import { prisma } from "@/lib/prisma";
import { getAuthenticatedPageContext } from "@/lib/page-context";
import { getTripChecklistBoard } from "@/lib/services/checklist";
import { getPackageTrackerSummary } from "@/lib/services/package-installments";
import { AppShell } from "@/components/layout/app-shell";
import { ForbiddenState } from "@/components/layout/forbidden-state";
import { SuperAdminPanel } from "@/components/admin/super-admin-panel";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  const ctx = await getAuthenticatedPageContext();

  if (!ctx.isSuperAdmin) {
    return (
      <AppShell
        tripName={ctx.trip.name}
        actor={{
          name: ctx.actorName,
          role: ctx.effectiveRole,
          hasMemberColumn: Boolean(ctx.member),
        }}
      >
        <ForbiddenState
          title="Super Admin Management Restricted"
          message="Normal members cannot access Super Admin controls."
        />
      </AppShell>
    );
  }

  const [board, activeTokenCount, packageTracker, expenseCount] =
    await Promise.all([
      getTripChecklistBoard(ctx.trip.id),
      prisma.tripMember.count({
        where: {
          tripId: ctx.trip.id,
          status: "ACTIVE",
          accessTokenHash: { not: null },
          tokenRevokedAt: null,
        },
      }),
      getPackageTrackerSummary(ctx.trip.id),
      prisma.expense.count({ where: { tripId: ctx.trip.id } }),
    ]);

  return (
    <AppShell
      tripName={ctx.trip.name}
      actor={{
        name: ctx.actorName,
        role: ctx.effectiveRole,
        hasMemberColumn: Boolean(ctx.member),
      }}
    >
      <SuperAdminPanel
        trip={{
          id: ctx.trip.id,
          name: ctx.trip.name,
          subtitle: ctx.trip.subtitle,
          description: ctx.trip.description,
          allowMemberCategoryCreate: ctx.trip.allowMemberCategoryCreate,
          allowMemberItemCreate: ctx.trip.allowMemberItemCreate,
          allowMemberItemEdit: ctx.trip.allowMemberItemEdit,
          allowMemberItemDelete: ctx.trip.allowMemberItemDelete,
        }}
        progress={board.progress}
        activeTokenCount={activeTokenCount}
        packageTracker={packageTracker}
        expenseCount={expenseCount}
      />
    </AppShell>
  );
}
