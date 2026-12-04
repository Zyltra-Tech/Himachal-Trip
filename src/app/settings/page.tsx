import { prisma } from "@/lib/prisma";
import { getAuthenticatedPageContext } from "@/lib/page-context";
import { AppShell } from "@/components/layout/app-shell";
import { SettingsManager } from "@/components/settings/settings-manager";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await getAuthenticatedPageContext();

  const settings = await prisma.appSettings.upsert({
    where: { key: "global" },
    update: {},
    create: { key: "global" },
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
      <SettingsManager
        isSuperAdmin={ctx.isSuperAdmin}
        initialAppSettings={{
          siteName: settings.siteName,
          snowfallDefaultEnabled: settings.snowfallDefaultEnabled,
          realtimeSyncIntervalMs: settings.realtimeSyncIntervalMs,
          maintenanceMode: settings.maintenanceMode,
        }}
      />
    </AppShell>
  );
}
