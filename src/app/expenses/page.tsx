import { getAuthenticatedPageContext } from "@/lib/page-context";
import { getTripExpenseLedger } from "@/lib/services/expenses";
import { getPackageTrackerSummary } from "@/lib/services/package-installments";
import { getGroupWalletSummary } from "@/lib/services/wallet";
import { AppShell } from "@/components/layout/app-shell";
import { ExpensesWorkspace } from "@/components/expenses/expenses-workspace";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const ctx = await getAuthenticatedPageContext();
  const [ledger, packageTracker, walletSummary] = await Promise.all([
    getTripExpenseLedger(ctx.trip.id),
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
      <ExpensesWorkspace
        initialPackageTracker={packageTracker}
        initialWalletSummary={walletSummary}
        initialLedger={{
          trip: { id: ctx.trip.id, name: ctx.trip.name },
          isSuperAdmin: ctx.isSuperAdmin,
          currentMember: ctx.member
            ? { id: ctx.member.id, name: ctx.member.displayName }
            : null,
          ...ledger,
        }}
      />
    </AppShell>
  );
}
