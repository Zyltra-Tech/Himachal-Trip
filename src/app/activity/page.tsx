import { prisma } from "@/lib/prisma";
import { getAuthenticatedPageContext } from "@/lib/page-context";
import { AppShell } from "@/components/layout/app-shell";
import { ActivityFeed } from "@/components/activity/activity-feed";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const ctx = await getAuthenticatedPageContext();

  const activities = await prisma.activityLog.findMany({
    where: { tripId: ctx.trip.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      actorName: true,
      action: true,
      description: true,
      categoryName: true,
      itemName: true,
      createdAt: true,
    },
  });

  return (
    <AppShell
      tripName={ctx.trip.name}
      actor={{
        name: ctx.actorName,
        role: ctx.effectiveRole,
        hasMemberColumn: Boolean(ctx.member),
      }}
    >
      <ActivityFeed
        initialActivities={activities.map((a) => ({
          ...a,
          createdAt: a.createdAt.toISOString(),
        }))}
      />
    </AppShell>
  );
}
