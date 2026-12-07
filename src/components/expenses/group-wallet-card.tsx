"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Coins,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatInrFromPaise } from "@/lib/expenses";
import type {
  GroupWalletSummary,
  WalletTransactionDTO,
} from "@/lib/services/wallet";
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
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const USAGE_CATEGORIES = [
  "Food",
  "Drinks",
  "Snacks & Tea",
  "Transport",
  "Activities",
  "Other",
];

export function GroupWalletCard({
  initialSummary,
  isSuperAdmin,
  onUpdated,
}: {
  initialSummary: GroupWalletSummary;
  isSuperAdmin: boolean;
  onUpdated?: (next: GroupWalletSummary) => void;
}) {
  const [wallet, setWallet] = useState<GroupWalletSummary>(initialSummary);
  const [busy, setBusy] = useState(false);

  // Sync if parent updates via SSE
  useEffect(() => {
    setWallet(initialSummary);
  }, [initialSummary]);

  // Top-up modal state
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpTitle, setTopUpTitle] = useState("Initial Group Pool");
  const [topUpMode, setTopUpMode] = useState<"PER_PERSON" | "CUSTOM">(
    "PER_PERSON"
  );
  const [perPersonRupees, setPerPersonRupees] = useState("2000");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(() =>
    initialSummary.activeMembers.map((m) => m.id)
  );
  const [customTopUpRupees, setCustomTopUpRupees] = useState("");
  const [topUpNotes, setTopUpNotes] = useState("");

  useEffect(() => {
    const validIds = new Set(wallet.activeMembers.map((m) => m.id));
    setSelectedMemberIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      return kept.length > 0 ? kept : wallet.activeMembers.map((m) => m.id);
    });
  }, [wallet.activeMembers]);

  // Deduct usage modal state
  const [deductOpen, setDeductOpen] = useState(false);
  const [deductTitle, setDeductTitle] = useState("");
  const [deductCategory, setDeductCategory] = useState("Food");
  const [deductRupees, setDeductRupees] = useState("");
  const [deductNotes, setDeductNotes] = useState("");

  // Delete / Reset confirmation state
  const [deleteTarget, setDeleteTarget] = useState<WalletTransactionDTO | null>(
    null
  );
  const [resetOpen, setResetOpen] = useState(false);

  const toggleContributor = (memberId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const computedTopUpPreview = useMemo(() => {
    if (topUpMode === "CUSTOM") {
      const amt = Number(customTopUpRupees);
      return Number.isFinite(amt) && amt > 0 ? Math.round(amt * 100) : 0;
    }
    const per = Number(perPersonRupees);
    const cnt = selectedMemberIds.length;
    if (!Number.isFinite(per) || per <= 0 || cnt < 1) {
      return 0;
    }
    return Math.round(per * 100) * cnt;
  }, [topUpMode, customTopUpRupees, perPersonRupees, selectedMemberIds.length]);

  const applySummary = (next: GroupWalletSummary) => {
    setWallet(next);
    onUpdated?.(next);
  };

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    if (computedTopUpPreview <= 0) {
      toast.error("Please enter a valid deposit amount");
      return;
    }

    setBusy(true);
    try {
      const payload =
        topUpMode === "PER_PERSON"
          ? {
              action: "TOP_UP",
              tripId: wallet.tripId,
              title: topUpTitle.trim() || "Group Wallet Top-Up",
              mode: "PER_PERSON",
              perPersonRupees: Number(perPersonRupees),
              participantMemberIds: selectedMemberIds,
              notes: topUpNotes.trim(),
            }
          : {
              action: "TOP_UP",
              tripId: wallet.tripId,
              title: topUpTitle.trim() || "Group Wallet Top-Up",
              mode: "CUSTOM",
              amountRupees: Number(customTopUpRupees),
              notes: topUpNotes.trim(),
            };

      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not add funds");
      }
      applySummary(data);
      setTopUpOpen(false);
      setTopUpNotes("");
      setCustomTopUpRupees("");
      toast.success(
        `Added ${formatInrFromPaise(computedTopUpPreview)} to Group Wallet!`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add funds");
    } finally {
      setBusy(false);
    }
  };

  const handleDeduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;

    const amt = Number(deductRupees);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid usage amount greater than ₹0");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DEDUCT",
          tripId: wallet.tripId,
          title: deductTitle.trim(),
          category: deductCategory,
          amountRupees: amt,
          notes: deductNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not deduct wallet balance");
      }
      applySummary(data);
      setDeductOpen(false);
      setDeductTitle("");
      setDeductRupees("");
      setDeductNotes("");
      toast.success(
        `Deducted ${formatInrFromPaise(Math.round(amt * 100))} from Group Wallet`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Deduction failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTx = async () => {
    if (!isSuperAdmin || !deleteTarget) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/wallet/${deleteTarget.id}?tripId=${encodeURIComponent(
          wallet.tripId
        )}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not delete wallet entry");
      }
      applySummary(data);
      setDeleteTarget(null);
      toast.success("Wallet entry removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const handleResetWallet = async () => {
    if (!isSuperAdmin) return;
    setBusy(true);
    try {
      const res = await fetch("/api/wallet/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tripId: wallet.tripId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not reset wallet");
      }
      if (data.wallet) {
        applySummary(data.wallet);
      }
      setResetOpen(false);
      toast.success("Group wallet ledger cleared");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setBusy(false);
    }
  };

  const balanceStatusVariant =
    wallet.totalAddedPaise === 0
      ? "outline"
      : wallet.balancePaise <= 0
      ? "destructive"
      : wallet.remainingPercent <= 20
      ? "warning"
      : "success";

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Badge variant="secondary">
                <Coins className="h-3 w-3" />
                Shared Trip Wallet
              </Badge>
              <Badge variant={balanceStatusVariant}>
                {wallet.totalAddedPaise === 0
                  ? "No Pool Added Yet"
                  : wallet.balancePaise <= 0
                  ? "Pool Exhausted (₹0 left)"
                  : `${wallet.remainingPercent}% Remaining`}
              </Badge>
              {!isSuperAdmin && (
                <Badge variant="outline">Managed by Super Admin</Badge>
              )}
            </div>
            <CardTitle className="text-xl sm:text-2xl flex items-center gap-2">
              <Wallet className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Common Pool Balance —{" "}
              <span
                className={cn(
                  wallet.balancePaise > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                )}
              >
                {formatInrFromPaise(wallet.balancePaise)}
              </span>
            </CardTitle>
            <CardDescription className="mt-1">
              Pooled group cash for food, drinks, snacks &amp; shared petty
              expenses until the pool finishes.
            </CardDescription>
          </div>

          {isSuperAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setSelectedMemberIds(wallet.activeMembers.map((m) => m.id));
                  setTopUpOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Funds
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={wallet.balancePaise <= 0}
                onClick={() => setDeductOpen(true)}
              >
                <Minus className="h-4 w-4" />
                Deduct Usage
              </Button>
              {wallet.transactions.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => setResetOpen(true)}
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </Button>
              )}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Progress & Totals */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[var(--border)] bg-emerald-50/75 dark:bg-emerald-950/25 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                Total Collected
              </p>
              <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                {formatInrFromPaise(wallet.totalAddedPaise)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-rose-50/75 dark:bg-rose-950/25 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                Total Used (Food, Drinks, etc.)
              </p>
              <p className="text-xl font-extrabold text-rose-700 dark:text-rose-300 mt-0.5">
                {formatInrFromPaise(wallet.totalSpentPaise)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-sky-50/85 dark:bg-sky-950/35 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                Available Balance
              </p>
              <p className="text-xl font-extrabold text-sky-700 dark:text-sky-300 mt-0.5">
                {formatInrFromPaise(wallet.balancePaise)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
              <span>Wallet Balance Meter</span>
              <span>{wallet.remainingPercent}% remaining</span>
            </div>
            <Progress value={wallet.remainingPercent} />
          </div>
        </div>

        {/* Transaction Feed */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Wallet Activity ({wallet.transactions.length})
          </p>

          {wallet.transactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted-foreground)]">
              {isSuperAdmin
                ? 'Tap "Add Funds" to collect equal contributions (e.g. 10 members × ₹2,000) into the shared trip wallet.'
                : "No wallet contributions or usage recorded yet."}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-white/55 dark:bg-slate-900/40 px-4">
              {wallet.transactions.map((tx) => {
                const isTopUp = tx.type === "TOP_UP";
                return (
                  <div
                    key={tx.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={cn(
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                          isTopUp
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                        )}
                      >
                        {isTopUp ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold">{tx.title}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {tx.category}
                          </Badge>
                          {tx.contributorCount && tx.perPersonPaise && (
                            <Badge variant="secondary" className="text-[10px]">
                              <Users className="h-2.5 w-2.5" />
                              {tx.contributorCount} ×{" "}
                              {formatInrFromPaise(tx.perPersonPaise)}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--muted-foreground)]">
                          By {tx.createdByName} •{" "}
                          {new Date(tx.occurredAt).toLocaleString()}
                          {tx.notes ? ` • ${tx.notes}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 pl-10 sm:pl-0 shrink-0">
                      <div className="text-left sm:text-right">
                        <p
                          className={cn(
                            "text-sm sm:text-base font-extrabold",
                            isTopUp
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          )}
                        >
                          {isTopUp ? "+" : "-"}
                          {formatInrFromPaise(tx.amountPaise)}
                        </p>
                        <p className="text-[10px] text-[var(--muted-foreground)]">
                          Bal: {formatInrFromPaise(tx.runningBalancePaise)}
                        </p>
                      </div>

                      {isSuperAdmin && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Remove ${tx.title}`}
                          onClick={() => setDeleteTarget(tx)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>

      {/* Add Pool Funds Dialog */}
      <Dialog open={topUpOpen} onOpenChange={setTopUpOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Funds to Group Wallet</DialogTitle>
            <DialogDescription>
              Collect an equal pool contribution per traveler or add a custom
              top-up amount.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTopUp} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant={topUpMode === "PER_PERSON" ? "default" : "outline"}
                onClick={() => setTopUpMode("PER_PERSON")}
              >
                Equal Per Person
              </Button>
              <Button
                type="button"
                size="sm"
                variant={topUpMode === "CUSTOM" ? "default" : "outline"}
                onClick={() => setTopUpMode("CUSTOM")}
              >
                Custom Total
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wallet-topup-title">Description</Label>
              <Input
                id="wallet-topup-title"
                required
                placeholder="e.g. Initial Group Pool / Round 2 Top-Up"
                value={topUpTitle}
                onChange={(e) => setTopUpTitle(e.target.value)}
              />
            </div>

            {topUpMode === "PER_PERSON" ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wallet-per-person">Per Person (₹)</Label>
                  <Input
                    id="wallet-per-person"
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={perPersonRupees}
                    onChange={(e) => setPerPersonRupees(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs sm:text-sm">
                      Trip Members ({selectedMemberIds.length} of{" "}
                      {wallet.activeMembers.length} selected)
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() =>
                          setSelectedMemberIds(
                            wallet.activeMembers.map((m) => m.id)
                          )
                        }
                      >
                        Select All
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setSelectedMemberIds([])}
                      >
                        Clear
                      </Button>
                    </div>
                  </div>

                  {wallet.activeMembers.length === 0 ? (
                    <p className="text-xs text-rose-600 dark:text-rose-400">
                      No active trip members yet. Add members or switch to
                      Custom Total.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto rounded-xl border border-[var(--border)] bg-white/55 dark:bg-slate-900/50 p-2">
                      {wallet.activeMembers.map((member) => {
                        const checked = selectedMemberIds.includes(member.id);
                        return (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => toggleContributor(member.id)}
                            className={cn(
                              "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition-colors",
                              checked
                                ? "border-sky-500 bg-sky-50/90 text-sky-900 dark:bg-sky-950/50 dark:text-sky-100"
                                : "border-[var(--border)] bg-white/60 dark:bg-slate-900/40 text-[var(--muted-foreground)]"
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                checked
                                  ? "border-sky-600 bg-sky-600 text-white"
                                  : "border-slate-300 dark:border-slate-700"
                              )}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </span>
                            <span className="truncate">
                              {member.displayName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="wallet-custom-amount">Total Amount (₹)</Label>
                <Input
                  id="wallet-custom-amount"
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  placeholder="5000"
                  value={customTopUpRupees}
                  onChange={(e) => setCustomTopUpRupees(e.target.value)}
                />
              </div>
            )}

            <div className="rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 p-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                Amount to Add:
              </span>
              <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                {formatInrFromPaise(computedTopUpPreview)}
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wallet-topup-notes">Notes (Optional)</Label>
              <Input
                id="wallet-topup-notes"
                placeholder="e.g. Collected via UPI before departure"
                value={topUpNotes}
                onChange={(e) => setTopUpNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTopUpOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy || computedTopUpPreview <= 0}>
                {busy ? "Adding..." : "Add to Wallet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deduct Usage Dialog */}
      <Dialog open={deductOpen} onOpenChange={setDeductOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Deduct Usage from Wallet</DialogTitle>
            <DialogDescription>
              Available balance:{" "}
              <strong>{formatInrFromPaise(wallet.balancePaise)}</strong>
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDeduct} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Usage Category</Label>
              <div className="flex flex-wrap gap-1.5">
                {USAGE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDeductCategory(cat)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-semibold border transition-colors",
                      deductCategory === cat
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent"
                        : "border-[var(--border)] bg-white/70 dark:bg-slate-900/50"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wallet-deduct-title">Spent On</Label>
              <Input
                id="wallet-deduct-title"
                required
                placeholder="e.g. Dinner at Cafe 1947 / Water & Drinks"
                value={deductTitle}
                onChange={(e) => setDeductTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wallet-deduct-amount">Amount Used (₹)</Label>
              <Input
                id="wallet-deduct-amount"
                type="number"
                min="1"
                step="0.01"
                required
                placeholder="1450"
                value={deductRupees}
                onChange={(e) => setDeductRupees(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wallet-deduct-notes">Notes (Optional)</Label>
              <Input
                id="wallet-deduct-notes"
                placeholder="e.g. 10 plates momos + chai"
                value={deductNotes}
                onChange={(e) => setDeductNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeductOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Deducting..." : "Deduct from Balance"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Entry Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Wallet Entry?</DialogTitle>
            <DialogDescription>
              This deletes <strong>{deleteTarget?.title}</strong> (
              {deleteTarget
                ? formatInrFromPaise(deleteTarget.amountPaise)
                : ""}
              ) and recalculates the wallet balance.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteTx}
              disabled={busy}
            >
              {busy ? "Removing..." : "Remove Entry"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Wallet Confirmation */}
      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Group Wallet?</DialogTitle>
            <DialogDescription>
              This permanently clears all {wallet.transactions.length} wallet
              deposits and usage entries, resetting balance to ₹0.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleResetWallet}
              disabled={busy}
            >
              {busy ? "Resetting..." : "Yes, Reset Wallet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
