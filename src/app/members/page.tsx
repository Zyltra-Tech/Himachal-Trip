import { getAuthenticatedPageContext } from "@/lib/page-context";
import { getTripChecklistBoard } from "@/lib/services/checklist";
import { listTripMembers } from "@/lib/services/members";
import { AppShell } from "@/components/layout/app-shell";
import { MembersManager } from "@/components/members/members-manager";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const ctx = await getAuthenticatedPageContext();

  const [allMembers, board] = await Promise.all([
    listTripMembers(ctx.trip.id),
    getTripChecklistBoard(ctx.trip.id),
  ]);

  const visibleMembers = ctx.isSuperAdmin
    ? allMembers
    : allMembers.filter((m) => m.status === "ACTIVE");

  const progressMap = new Map(
    board.progress.members.map((pm) => [pm.memberId, pm])
  );

  return (
    <AppShell
      tripName={ctx.trip.name}
      actor={{
        name: ctx.actorName,
        role: ctx.effectiveRole,
        hasMemberColumn: Boolean(ctx.member),
      }}
    >
      <MembersManager
        tripId={ctx.trip.id}
        tripName={ctx.trip.name}
        currentMemberId={ctx.member?.id ?? null}
        isSuperAdmin={ctx.isSuperAdmin}
        initialMembers={visibleMembers.map((m) => {
          const stats = progressMap.get(m.id);
          return {
            id: m.id,
            name: m.displayName,
            contactNote: ctx.isSuperAdmin ? m.contactNote : undefined,
            role: m.role,
            status: m.status,
            hasActiveToken: ctx.isSuperAdmin
              ? Boolean(m.accessTokenHash && !m.tokenRevokedAt)
              : undefined,
            tokenIssuedAt:
              ctx.isSuperAdmin && m.tokenIssuedAt
                ? m.tokenIssuedAt.toISOString()
                : null,
            tokenRevokedAt:
              ctx.isSuperAdmin && m.tokenRevokedAt
                ? m.tokenRevokedAt.toISOString()
                : null,
            lastAccessedAt:
              ctx.isSuperAdmin && m.lastAccessedAt
                ? m.lastAccessedAt.toISOString()
                : null,
            joinedAt: m.joinedAt.toISOString(),
            removedAt: m.removedAt ? m.removedAt.toISOString() : null,
            percentage: stats?.percentage ?? 0,
            packedItems: stats?.packedItems ?? 0,
            totalItems: stats?.totalItems ?? board.progress.totalItems,
          };
        })}
      />
    </AppShell>
  );
}
