import { prisma } from "@/lib/prisma";
import { getAuthenticatedPageContext } from "@/lib/page-context";
import { getTripChecklistBoard } from "@/lib/services/checklist";
import { getLiveDestinationWeather } from "@/lib/weather";
import { getPackageTrackerSummary } from "@/lib/services/package-installments";
import { getGroupWalletSummary } from "@/lib/services/wallet";
import { AppShell } from "@/components/layout/app-shell";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ctx = await getAuthenticatedPageContext();

  const [
    board,
    recentActivities,
    activeTokenCount,
    weatherBySlug,
    packageTracker,
    walletSummary,
  ] = await Promise.all([
    getTripChecklistBoard(ctx.trip.id),
    prisma.activityLog.findMany({
      where: { tripId: ctx.trip.id },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        actorName: true,
        action: true,
        description: true,
        categoryName: true,
        itemName: true,
        createdAt: true,
      },
    }),
    ctx.isSuperAdmin
      ? prisma.tripMember.count({
          where: {
            tripId: ctx.trip.id,
            status: "ACTIVE",
            accessTokenHash: { not: null },
            tokenRevokedAt: null,
          },
        })
      : Promise.resolve(0),
    getLiveDestinationWeather(),
    getPackageTrackerSummary(ctx.trip.id),
    getGroupWalletSummary(ctx.trip.id),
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
      <DashboardView
        initialData={{
          tripId: ctx.trip.id,
          tripName: ctx.trip.name,
          tripSubtitle: ctx.trip.subtitle,
          actorName: ctx.actorName,
          currentMemberId: ctx.member?.id ?? null,
          isSuperAdmin: ctx.isSuperAdmin,
          activeTokenCount,
          progress: board.progress,
          weatherBySlug,
          packageTracker,
          walletSummary,
          recentActivities: recentActivities.map((a) => ({
            ...a,
            createdAt: a.createdAt.toISOString(),
          })),
        }}
      />
    </AppShell>
  );
}
