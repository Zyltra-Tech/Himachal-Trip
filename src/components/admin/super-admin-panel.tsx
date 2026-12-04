"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CheckSquare,
  KeyRound,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { PackageTracker } from "@/components/winter/package-tracker";
import type { PackageTrackerSummary } from "@/lib/services/package-installments";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Switch } from "@/components/ui/switch";
import type { TripProgressSummary } from "@/lib/progress";

export function SuperAdminPanel({
  trip,
  progress,
  activeTokenCount,
  packageTracker,
  expenseCount,
}: {
  trip: {
    id: string;
    name: string;
    subtitle: string | null;
    description: string | null;
    allowMemberCategoryCreate: boolean;
    allowMemberItemCreate: boolean;
    allowMemberItemEdit: boolean;
    allowMemberItemDelete: boolean;
  };
  progress: TripProgressSummary;
  activeTokenCount: number;
  packageTracker: PackageTrackerSummary;
  expenseCount: number;
}) {
  const [name, setName] = useState(trip.name);
  const [subtitle, setSubtitle] = useState(trip.subtitle || "");
  const [description, setDescription] = useState(trip.description || "");
  const [allowMemberCategoryCreate, setAllowMemberCategoryCreate] = useState(
    trip.allowMemberCategoryCreate
  );
  const [allowMemberItemCreate, setAllowMemberItemCreate] = useState(
    trip.allowMemberItemCreate
  );
  const [allowMemberItemEdit, setAllowMemberItemEdit] = useState(
    trip.allowMemberItemEdit
  );
  const [allowMemberItemDelete, setAllowMemberItemDelete] = useState(
    trip.allowMemberItemDelete
  );
  const [saving, setSaving] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resettingExpenses, setResettingExpenses] = useState(false);
  const [localExpenseCount, setLocalExpenseCount] = useState(expenseCount);

  const handleResetExpenses = async () => {
    setResettingExpenses(true);
    try {
      const res = await fetch("/api/expenses/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tripId: trip.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not reset expenses");
      }
      setLocalExpenseCount(0);
      setResetConfirmOpen(false);
      toast.success("All trip expenses and settlements cleared");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setResettingExpenses(false);
    }
  };

  const handleSaveTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/trip", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: trip.id,
          name,
          subtitle,
          description,
          allowMemberCategoryCreate,
          allowMemberItemCreate,
          allowMemberItemEdit,
          allowMemberItemDelete,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update trip settings");
      }
      toast.success("Trip details and member permissions saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <ShieldCheck className="h-7 w-7 text-sky-600 dark:text-sky-400" />
            Super Admin Command Center
          </h1>
          <p className="text-sm text-[var(--muted-foreground)] mt-1">
            Manage trip metadata, member permissions, private WhatsApp links,
            and group readiness.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/members">
              <KeyRound className="h-4 w-4" />
              Members &amp; Links ({activeTokenCount})
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings">
              <Settings className="h-4 w-4" />
              App Settings
            </Link>
          </Button>
        </div>
      </div>

      {/* Trip Readiness Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            Overall Packing
          </p>
          <p className="text-3xl font-extrabold mt-2">
            {progress.overallPercentage}%
          </p>
          <Progress value={progress.overallPercentage} className="mt-3" />
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            Total Categories &amp; Products
          </p>
          <p className="text-3xl font-extrabold mt-2">
            {progress.categories.length} / {progress.totalItems}
          </p>
          <Link
            href="/checklist"
            className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline mt-3 inline-flex items-center gap-1"
          >
            <CheckSquare className="h-3.5 w-3.5" /> Manage Checklist Matrix
          </Link>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            Active Travelers &amp; Links
          </p>
          <p className="text-3xl font-extrabold mt-2">
            {progress.totalActiveMembers}
          </p>
          <Link
            href="/members"
            className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline mt-3 inline-flex items-center gap-1"
          >
            <Users className="h-3.5 w-3.5" /> {activeTokenCount} active links
          </Link>
        </Card>
      </div>

      {/* Package Price Installments Control */}
      <PackageTracker initialSummary={packageTracker} isSuperAdmin />

      {/* Expense Management & Reset */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Expense Ledger Controls
            </CardTitle>
            <CardDescription>
              Only Super Admin can create, split, settle, or reset expenses.
              Currently tracking <strong>{localExpenseCount}</strong> logged
              Splitwise expense{localExpenseCount === 1 ? "" : "s"}.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/expenses">Add &amp; Manage Expenses</Link>
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={localExpenseCount === 0}
              onClick={() => setResetConfirmOpen(true)}
            >
              <RotateCcw className="h-4 w-4" />
              Reset All Expenses
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* Trip & Permissions Form */}
      <Card>
        <CardHeader>
          <CardTitle>Trip Configuration &amp; Member Permissions</CardTitle>
          <CardDescription>
            Control what Normal Members can create, edit, or delete on the
            shared checklist. Individual checkbox ownership always remains
            strictly per-member.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveTrip} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="trip-name">Trip Name</Label>
                <Input
                  id="trip-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trip-subtitle">Route Subtitle</Label>
                <Input
                  id="trip-subtitle"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trip-desc">Expedition Description</Label>
              <textarea
                id="trip-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-[var(--input)] bg-white/80 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              />
            </div>

            <div className="space-y-3 pt-2">
              <h3 className="text-sm font-bold">Normal Member Permissions</h3>
              {[
                {
                  label: "Allow members to create categories",
                  hint: "Let non-admin travelers add new checklist categories",
                  value: allowMemberCategoryCreate,
                  setter: setAllowMemberCategoryCreate,
                },
                {
                  label: "Allow members to add products",
                  hint: "Let non-admin travelers propose new packing products",
                  value: allowMemberItemCreate,
                  setter: setAllowMemberItemCreate,
                },
                {
                  label: "Allow members to edit products",
                  hint: "Let non-admin travelers rename or update product specs",
                  value: allowMemberItemEdit,
                  setter: setAllowMemberItemEdit,
                },
                {
                  label: "Allow members to delete products",
                  hint: "Let non-admin travelers remove products from categories",
                  value: allowMemberItemDelete,
                  setter: setAllowMemberItemDelete,
                },
              ].map((perm) => (
                <div
                  key={perm.label}
                  className="flex items-center justify-between rounded-xl border border-[var(--border)] p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold">{perm.label}</p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {perm.hint}
                    </p>
                  </div>
                  <Switch
                    checked={perm.value}
                    onCheckedChange={perm.setter}
                  />
                </div>
              ))}
            </div>

            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Saving Configuration..." : "Save Trip Configuration"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset All Trip Expenses</DialogTitle>
            <DialogDescription>
              Are you sure you want to clear all{" "}
              <strong>{localExpenseCount}</strong> expenses and settlements?
              Every traveler&apos;s balance will reset to ₹0.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setResetConfirmOpen(false)}
              disabled={resettingExpenses}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleResetExpenses}
              disabled={resettingExpenses}
            >
              {resettingExpenses ? "Resetting..." : "Yes, Reset All Expenses"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
