import { getAuthenticatedPageContext } from "@/lib/page-context";
import { AppShell } from "@/components/layout/app-shell";
import { PlacesToVisitSection } from "@/components/winter/places-to-visit-section";

export const dynamic = "force-dynamic";

export default async function PlacesToVisitPage() {
  const ctx = await getAuthenticatedPageContext();

  return (
    <AppShell
      tripName={ctx.trip.name}
      actor={{
        name: ctx.actorName,
        role: ctx.effectiveRole,
        hasMemberColumn: Boolean(ctx.member),
      }}
    >
      <PlacesToVisitSection />
    </AppShell>
  );
}
