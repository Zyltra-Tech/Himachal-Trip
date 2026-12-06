"use client";

import React, { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  IndianRupee,
  MessageCircle,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Trash2,
  Users,
  Wallet,
  Wifi,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  buildPaymentWhatsAppUrl,
  formatInrFromPaise,
  type MemberBalanceSummary,
  type SimplifiedDebt,
} from "@/lib/expenses";
import { useTripRealtime } from "@/hooks/use-trip-realtime";
import type { TripRealtimeEvent } from "@/lib/realtime";
import type { PackageTrackerSummary } from "@/lib/services/package-installments";
import type { GroupWalletSummary } from "@/lib/services/wallet";
import { PackageTracker } from "@/components/winter/package-tracker";
import { GroupWalletCard } from "@/components/expenses/group-wallet-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ExpenseLedgerPayload {
  trip: { id: string; name: string };
  isSuperAdmin: boolean;
  currentMember: { id: string; name: string } | null;
  activeMembers: Array<{
    id: string;
    name: string;
    contactNote?: string | null;
  }>;
  totalSpendPaise: number;
  balances: MemberBalanceSummary[];
  simplifiedDebts: SimplifiedDebt[];
  expenses: Array<{
    id: string;
    title: string;
    category: string;
    amountPaise: number;
    splitMode: string;
    paidByMemberId: string;
    paidByName: string;
    createdByMemberId: string | null;
    notes: string | null;
    incurredAt: string;
    shares: Array<{
      memberId: string;
      memberName: string;
      sharePaise: number;
    }>;
  }>;
  settlements: Array<{
    id: string;
    fromMemberId: string;
    fromName: string;
    toMemberId: string;
    toName: string;
    amountPaise: number;
    note: string | null;
    settledAt: string;
  }>;
}

const EXPENSE_CATEGORIES = [
  "Transport",
  "Stay",
  "Food",
  "Snow Gear",
  "Activities",
  "General",
];

export function ExpensesWorkspace({
  initialLedger,
  initialPackageTracker,
  initialWalletSummary,
}: {
  initialLedger: ExpenseLedgerPayload;
  initialPackageTracker?: PackageTrackerSummary;
  initialWalletSummary?: GroupWalletSummary;
}) {
  const [ledger, setLedger] = useState<ExpenseLedgerPayload>(initialLedger);
  const [packageTracker, setPackageTracker] = useState<
    PackageTrackerSummary | undefined
  >(initialPackageTracker);
  const [walletSummary, setWalletSummary] = useState<
    GroupWalletSummary | undefined
  >(initialWalletSummary);
  const [syncing, setSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<"expenses" | "settlements">(
    "expenses"
  );
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Add Expense Modal State
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Transport");
  const [amountRupees, setAmountRupees] = useState("");
  const [paidByMemberId, setPaidByMemberId] = useState(
    initialLedger.currentMember?.id ??
      initialLedger.activeMembers[0]?.id ??
      ""
  );
  const [splitMode, setSplitMode] = useState<"EQUAL" | "EXACT">("EQUAL");
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialLedger.activeMembers.map((m) => m.id)
  );
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Settle Up & Delete Modals
  const [settleTarget, setSettleTarget] = useState<SimplifiedDebt | null>(null);
  const [settleNote, setSettleNote] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const refreshLedger = useCallback(async () => {
    setSyncing(true);
    try {
      const [expRes, pkgRes, walletRes] = await Promise.all([
        fetch(`/api/expenses?tripId=${encodeURIComponent(ledger.trip.id)}`),
        fetch(`/api/package?tripId=${encodeURIComponent(ledger.trip.id)}`),
        fetch(`/api/wallet?tripId=${encodeURIComponent(ledger.trip.id)}`),
      ]);
      if (expRes.ok) {
        const next: ExpenseLedgerPayload = await expRes.json();
        setLedger(next);
      }
      if (pkgRes.ok) {
        const pkg = await pkgRes.json();
        setPackageTracker(pkg);
      }
      if (walletRes.ok) {
        const wallet = await walletRes.json();
        setWalletSummary(wallet);
      }
    } catch {
      // Silent retry next interval
    } finally {
      setSyncing(false);
    }
  }, [ledger.trip.id]);

  const handleTripEvent = useCallback(
    (event: TripRealtimeEvent) => {
      if (
        event.type === "expense_created" ||
        event.type === "expense_deleted" ||
        event.type === "expense_settled" ||
        event.type === "expense_reset" ||
        event.type === "package_updated" ||
        event.type === "wallet_updated" ||
        event.type === "wallet_reset" ||
        event.type === "member_joined" ||
        event.type === "member_updated"
      ) {
        if (event.type === "expense_created" && event.payload?.title) {
          toast.info(
            `${event.actorName} added expense "${String(event.payload.title)}"`
          );
        } else if (event.type === "expense_reset") {
          toast.info(`${event.actorName} reset all trip expenses`);
        }
        refreshLedger();
      }
    },
    [refreshLedger]
  );

  const realtimeStatus = useTripRealtime({
    tripId: ledger.trip.id,
    onSyncNeeded: refreshLedger,
    onTripEvent: handleTripEvent,
  });

  const openAddDialog = () => {
    if (!ledger.isSuperAdmin) return;
    setTitle("");
    setCategory("Transport");
    setAmountRupees("");
    setPaidByMemberId(
      ledger.currentMember?.id ?? ledger.activeMembers[0]?.id ?? ""
    );
    setSplitMode("EQUAL");
    setSelectedIds(ledger.activeMembers.map((m) => m.id));
    setExactAmounts({});
    setNotes("");
    setAddOpen(true);
  };

  const toggleParticipant = (memberId: string) => {
    setSelectedIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const equalPerPersonLabel = useMemo(() => {
    const amt = Number(amountRupees);
    if (!Number.isFinite(amt) || amt <= 0 || selectedIds.length === 0) {
      return null;
    }
    return formatInrFromPaise(Math.round((amt * 100) / selectedIds.length));
  }, [amountRupees, selectedIds.length]);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ledger.isSuperAdmin) return;
    const parsedAmount = Number(amountRupees);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Please enter a valid amount greater than ₹0");
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        splitMode === "EQUAL"
          ? {
              tripId: ledger.trip.id,
              title,
              category,
              amountRupees: parsedAmount,
              paidByMemberId,
              splitMode: "EQUAL" as const,
              participantMemberIds: selectedIds,
              notes,
            }
          : {
              tripId: ledger.trip.id,
              title,
              category,
              amountRupees: parsedAmount,
              paidByMemberId,
              splitMode: "EXACT" as const,
              exactShares: ledger.activeMembers.map((m) => ({
                memberId: m.id,
                amountRupees: Number(exactAmounts[m.id] || 0),
              })),
              notes,
            };

      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not save expense");
      }

      toast.success("Expense added & balances updated!");
      setAddOpen(false);
      await refreshLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Expense error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/expenses/settle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: ledger.trip.id,
          fromMemberId: settleTarget.fromMemberId,
          toMemberId: settleTarget.toMemberId,
          amountRupees: settleTarget.amountPaise / 100,
          note: settleNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Settlement failed");
      }
      toast.success(
        `Marked ${formatInrFromPaise(settleTarget.amountPaise)} settled!`
      );
      setSettleTarget(null);
      setSettleNote("");
      await refreshLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Settlement error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/expenses/${deleteTarget.id}?tripId=${encodeURIComponent(
          ledger.trip.id
        )}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not delete expense");
      }
      toast.success("Expense deleted");
      setDeleteTarget(null);
      await refreshLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAllExpenses = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/expenses/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tripId: ledger.trip.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not reset expenses");
      }
      toast.success("All trip expenses and settlements have been cleared");
      setResetConfirmOpen(false);
      await refreshLedger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSubmitting(false);
    }
  };

  const myBalance = ledger.currentMember
    ? ledger.balances.find((b) => b.memberId === ledger.currentMember!.id)
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Badge
                variant={
                  realtimeStatus === "connected"
                    ? "success"
                    : realtimeStatus === "reconnecting"
                    ? "warning"
                    : "destructive"
                }
              >
                {realtimeStatus === "offline" ? (
                  <WifiOff className="h-3 w-3" />
                ) : (
                  <Wifi className="h-3 w-3" />
                )}
                {realtimeStatus === "connected"
                  ? "Connected"
                  : realtimeStatus === "reconnecting"
                  ? "Reconnecting..."
                  : "Offline"}
              </Badge>
              <Badge variant="secondary">Splitwise &amp; WhatsApp</Badge>
              {!ledger.isSuperAdmin && (
                <Badge variant="outline">Managed by Super Admin</Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <Wallet className="h-7 w-7 text-sky-600 dark:text-sky-400" />
              Trip Expenses
            </h1>
            <p className="text-sm text-[var(--muted-foreground)] mt-1">
              {ledger.isSuperAdmin
                ? "Log who paid, choose who shares it, and send one-tap WhatsApp payment reminders."
                : "View shared trip splits and balances. Only the Super Admin can add, edit, or reset expenses."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={refreshLedger}
              disabled={syncing}
            >
              <RefreshCw
                className={cn("h-4 w-4", syncing && "animate-spin")}
              />
              <span className="hidden sm:inline">Sync</span>
            </Button>
            {ledger.isSuperAdmin &&
              (ledger.expenses.length > 0 || ledger.settlements.length > 0) && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setResetConfirmOpen(true)}
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset Expenses
                </Button>
              )}
            {ledger.isSuperAdmin && (
              <Button
                size="lg"
                onClick={openAddDialog}
                disabled={ledger.activeMembers.length === 0}
                className="w-full sm:w-auto"
              >
                <Plus className="h-4 w-4" />
                Add Expense
              </Button>
            )}
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-xl bg-white/75 dark:bg-slate-900/75 p-4 border border-[var(--border)]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Total Trip Spend
            </p>
            <p className="text-2xl font-extrabold mt-1">
              {formatInrFromPaise(ledger.totalSpendPaise)}
            </p>
          </div>

          <div className="rounded-xl bg-sky-50/90 dark:bg-sky-950/40 p-4 border border-sky-200/70 dark:border-sky-800/50">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              {myBalance ? `Your Balance (${myBalance.name})` : "Pending Transfers"}
            </p>
            {myBalance ? (
              <p
                className={cn(
                  "text-2xl font-extrabold mt-1",
                  myBalance.netBalancePaise > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : myBalance.netBalancePaise < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : ""
                )}
              >
                {myBalance.netBalancePaise > 0
                  ? `Get back ${formatInrFromPaise(myBalance.netBalancePaise)}`
                  : myBalance.netBalancePaise < 0
                  ? `You owe ${formatInrFromPaise(-myBalance.netBalancePaise)}`
                  : "All settled"}
              </p>
            ) : (
              <p className="text-2xl font-extrabold mt-1">
                {ledger.simplifiedDebts.length}
              </p>
            )}
          </div>

          <div className="rounded-xl bg-white/75 dark:bg-slate-900/75 p-4 border border-[var(--border)]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Expenses Logged
            </p>
            <p className="text-2xl font-extrabold mt-1">
              {ledger.expenses.length}
            </p>
          </div>
        </div>
      </div>

      {/* Shared Group Wallet */}
      {walletSummary && (
        <GroupWalletCard
          initialSummary={walletSummary}
          isSuperAdmin={ledger.isSuperAdmin}
          onUpdated={setWalletSummary}
        />
      )}

      {/* Who Owes Whom + WhatsApp Reminders */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <IndianRupee className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            Settle Up &amp; WhatsApp Reminders
          </CardTitle>
          <CardDescription>
            Simplified payments to settle everyone&apos;s balance cleanly.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {ledger.simplifiedDebts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center space-y-1">
              <CheckCircle2 className="h-7 w-7 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold">Everyone is settled up!</p>
              <p className="text-xs text-[var(--muted-foreground)]">
                {ledger.isSuperAdmin
                  ? "Add a shared expense above to calculate who owes whom."
                  : "Shared expenses logged by the Super Admin will appear here."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {ledger.simplifiedDebts.map((debt) => {
                const canSettleThis = ledger.isSuperAdmin;
                const waUrl = buildPaymentWhatsAppUrl({
                  fromName: debt.fromName,
                  toName: debt.toName,
                  fromContactNote: debt.fromContactNote,
                  amountPaise: debt.amountPaise,
                  tripName: ledger.trip.name,
                });

                return (
                  <div
                    key={`${debt.fromMemberId}->${debt.toMemberId}`}
                    className="rounded-2xl border border-[var(--border)] bg-white/75 dark:bg-slate-900/60 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold flex-wrap">
                        <span className="text-rose-600 dark:text-rose-400">
                          {debt.fromName}
                        </span>
                        <ArrowRight className="h-4 w-4 text-[var(--muted-foreground)]" />
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {debt.toName}
                        </span>
                      </div>
                      <span className="text-lg font-extrabold tracking-tight">
                        {formatInrFromPaise(debt.amountPaise)}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--muted-foreground)]">
                      {debt.fromName} needs to pay{" "}
                      <strong>{formatInrFromPaise(debt.amountPaise)}</strong> to{" "}
                      <strong>{debt.toName}</strong>
                    </p>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <Button asChild size="sm" className="flex-1 min-h-10">
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <MessageCircle className="h-4 w-4" />
                          Send WhatsApp Reminder
                        </a>
                      </Button>

                      {canSettleThis && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-10"
                          onClick={() => {
                            setSettleTarget(debt);
                            setSettleNote("");
                          }}
                        >
                          <Check className="h-4 w-4" />
                          Mark Settled
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Package Price Tracker */}
      {packageTracker && (
        <PackageTracker
          initialSummary={packageTracker}
          isSuperAdmin={ledger.isSuperAdmin}
          onUpdated={setPackageTracker}
        />
      )}

      {/* Member Balances */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            Member Balances
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ledger.balances.map((b) => (
              <div
                key={b.memberId}
                className="rounded-xl border border-[var(--border)] bg-white/60 dark:bg-slate-900/50 p-3.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{b.name}</p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Paid {formatInrFromPaise(b.totalPaidPaise)} • Share{" "}
                    {formatInrFromPaise(b.totalSharePaise)}
                  </p>
                </div>
                <Badge
                  variant={
                    b.netBalancePaise > 0
                      ? "success"
                      : b.netBalancePaise < 0
                      ? "destructive"
                      : "outline"
                  }
                >
                  {b.netBalancePaise > 0
                    ? `+${formatInrFromPaise(b.netBalancePaise)}`
                    : formatInrFromPaise(b.netBalancePaise)}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Expense List & Settlement History */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Receipt className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              Activity Ledger
            </CardTitle>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={activeTab === "expenses" ? "default" : "outline"}
              onClick={() => setActiveTab("expenses")}
            >
              Expenses ({ledger.expenses.length})
            </Button>
            <Button
              size="sm"
              variant={activeTab === "settlements" ? "default" : "outline"}
              onClick={() => setActiveTab("settlements")}
            >
              Settlements ({ledger.settlements.length})
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {activeTab === "expenses" ? (
            ledger.expenses.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)] py-8 text-center">
                {ledger.isSuperAdmin
                  ? 'No expenses logged yet. Tap "Add Expense" to split your first bill!'
                  : "No expenses logged yet. Only the Super Admin can log expenses."}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {ledger.expenses.map((exp) => {
                  const canDelete = ledger.isSuperAdmin;

                  return (
                    <div key={exp.id} className="py-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm sm:text-base">
                              {exp.title}
                            </span>
                            <Badge variant="secondary" className="text-[10px]">
                              {exp.category}
                            </Badge>
                          </div>
                          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                            Paid by <strong>{exp.paidByName}</strong> •{" "}
                            {new Date(exp.incurredAt).toLocaleDateString()}
                          </p>
                          {exp.notes && (
                            <p className="text-xs text-[var(--muted-foreground)] mt-1">
                              {exp.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-base font-extrabold">
                            {formatInrFromPaise(exp.amountPaise)}
                          </span>
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${exp.title}`}
                              onClick={() =>
                                setDeleteTarget({
                                  id: exp.id,
                                  title: exp.title,
                                })
                              }
                            >
                              <Trash2 className="h-4 w-4 text-rose-500" />
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Share Breakdown Chips */}
                      <div className="flex flex-wrap gap-1.5">
                        {exp.shares.map((s) => (
                          <Badge
                            key={s.memberId}
                            variant="outline"
                            className="text-[11px]"
                          >
                            {s.memberName}: {formatInrFromPaise(s.sharePaise)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : ledger.settlements.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)] py-8 text-center">
              No settlements recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {ledger.settlements.map((st) => (
                <div
                  key={st.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {st.fromName} paid {st.toName}{" "}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {formatInrFromPaise(st.amountPaise)}
                      </span>
                    </p>
                    {st.note && (
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {st.note}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    {new Date(st.settledAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Expense Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Shared Trip Expense</DialogTitle>
            <DialogDescription>
              Choose who paid and select who owes money back.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateExpense} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="exp-title">What was it for?</Label>
              <Input
                id="exp-title"
                required
                placeholder="e.g., Atal Tunnel Cab or Sethan Stay"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="exp-amount">Amount (₹)</Label>
                <Input
                  id="exp-amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="1"
                  required
                  placeholder="3000"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exp-payer">Paid By</Label>
                <select
                  id="exp-payer"
                  value={paidByMemberId}
                  onChange={(e) => setPaidByMemberId(e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-[var(--input)] bg-white/80 dark:bg-slate-900/70 px-3 text-sm"
                >
                  {ledger.activeMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Category</Label>
              <div className="flex flex-wrap gap-1.5">
                {EXPENSE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer",
                      category === cat
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent"
                        : "border-[var(--border)] bg-white/60 dark:bg-slate-900/50"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Split Mode</Label>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={splitMode === "EQUAL" ? "default" : "outline"}
                    onClick={() => setSplitMode("EQUAL")}
                  >
                    Equal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={splitMode === "EXACT" ? "default" : "outline"}
                    onClick={() => setSplitMode("EXACT")}
                  >
                    Custom ₹
                  </Button>
                </div>
              </div>

              {splitMode === "EQUAL" ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
                    <span>
                      Select travelers splitting this ({selectedIds.length}{" "}
                      selected)
                    </span>
                    <button
                      type="button"
                      className="font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                      onClick={() =>
                        setSelectedIds(
                          selectedIds.length === ledger.activeMembers.length
                            ? []
                            : ledger.activeMembers.map((m) => m.id)
                        )
                      }
                    >
                      {selectedIds.length === ledger.activeMembers.length
                        ? "Clear all"
                        : "Select all"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {ledger.activeMembers.map((m) => {
                      const active = selectedIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleParticipant(m.id)}
                          className={cn(
                            "flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer",
                            active
                              ? "border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100"
                              : "border-[var(--border)] bg-white/50 dark:bg-slate-900/40 text-[var(--muted-foreground)]"
                          )}
                        >
                          <span className="truncate">{m.name}</span>
                          {active && (
                            <Check className="h-4 w-4 text-sky-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {equalPerPersonLabel && (
                    <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                      {equalPerPersonLabel} per person
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {ledger.activeMembers.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="text-sm font-medium">{m.name}</span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0"
                        className="w-32"
                        value={exactAmounts[m.id] ?? ""}
                        onChange={(e) =>
                          setExactAmounts((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-notes">Notes (optional)</Label>
              <Input
                id="exp-notes"
                placeholder="Split between Manali cab passengers"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : "Save Expense"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Mark Settled Dialog */}
      <Dialog
        open={Boolean(settleTarget)}
        onOpenChange={(open) => !open && setSettleTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Payment Settlement</DialogTitle>
            <DialogDescription>
              Record that <strong>{settleTarget?.fromName}</strong> paid{" "}
              <strong>
                {settleTarget
                  ? formatInrFromPaise(settleTarget.amountPaise)
                  : ""}
              </strong>{" "}
              to <strong>{settleTarget?.toName}</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSettle} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="settle-note">Payment Note (optional)</Label>
              <Input
                id="settle-note"
                placeholder="e.g., Paid via UPI"
                value={settleNote}
                onChange={(e) => setSettleNote(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSettleTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Recording..." : "Mark as Settled"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset All Expenses Confirmation Dialog (Super Admin) */}
      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset All Trip Expenses</DialogTitle>
            <DialogDescription>
              This will permanently clear all{" "}
              <strong>{ledger.expenses.length}</strong> logged expenses and{" "}
              <strong>{ledger.settlements.length}</strong> settlements,
              resetting every traveler&apos;s Splitwise balance to ₹0. This
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setResetConfirmOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleResetAllExpenses}
              disabled={submitting}
            >
              {submitting ? "Resetting..." : "Yes, Clear All Expenses"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Expense Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Expense</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong>{deleteTarget?.title}</strong>? All member balances will
              recalculate automatically.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteExpense}
              disabled={submitting}
            >
              {submitting ? "Deleting..." : "Yes, Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
