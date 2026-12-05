import { getAuthenticatedPageContext } from "@/lib/page-context";
import { getTripPhotosWorkspaceData } from "@/lib/services/google-drive";
import { AppShell } from "@/components/layout/app-shell";
import { PhotosWorkspace } from "@/components/photos/photos-workspace";

export const dynamic = "force-dynamic";

export default async function PhotosPage() {
  const ctx = await getAuthenticatedPageContext();
  const data = await getTripPhotosWorkspaceData(ctx.trip.id);

  return (
    <AppShell
      tripName={ctx.trip.name}
      actor={{
        name: ctx.actorName,
        role: ctx.effectiveRole,
        hasMemberColumn: Boolean(ctx.member),
      }}
    >
      <PhotosWorkspace
        initialData={data}
        actorName={ctx.actorName}
        currentMemberId={ctx.member?.id ?? null}
        isSuperAdmin={ctx.isSuperAdmin}
      />
    </AppShell>
  );
}
