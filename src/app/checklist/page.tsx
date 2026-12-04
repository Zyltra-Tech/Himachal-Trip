import { getAuthenticatedPageContext } from "@/lib/page-context";
import { getTripChecklistBoard } from "@/lib/services/checklist";
import { AppShell } from "@/components/layout/app-shell";
import { ChecklistWorkspace } from "@/components/checklist/checklist-workspace";

export const dynamic = "force-dynamic";

export default async function ChecklistPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const [{ category }, ctx] = await Promise.all([
    searchParams,
    getAuthenticatedPageContext(),
  ]);

  const board = await getTripChecklistBoard(ctx.trip.id);

  return (
    <AppShell
      tripName={ctx.trip.name}
      actor={{
        name: ctx.actorName,
        role: ctx.effectiveRole,
        hasMemberColumn: Boolean(ctx.member),
      }}
    >
      <ChecklistWorkspace
        initialCategoryFilter={category || "all"}
        initialBoard={{
          trip: {
            id: ctx.trip.id,
            name: ctx.trip.name,
            subtitle: ctx.trip.subtitle,
            allowMemberCategoryCreate: ctx.trip.allowMemberCategoryCreate,
            allowMemberItemCreate: ctx.trip.allowMemberItemCreate,
            allowMemberItemEdit: ctx.trip.allowMemberItemEdit,
            allowMemberItemDelete: ctx.trip.allowMemberItemDelete,
          },
          isSuperAdmin: ctx.isSuperAdmin,
          currentMember: ctx.member
            ? {
                id: ctx.member.id,
                name: ctx.member.displayName,
                role: ctx.member.role,
              }
            : null,
          members: board.members.map((m) => ({
            id: m.id,
            name: m.name,
            role: m.role,
            status: m.status,
          })),
          categories: board.categories,
          completionMatrix: board.completionMatrix,
          progress: board.progress,
        }}
      />
    </AppShell>
  );
}
