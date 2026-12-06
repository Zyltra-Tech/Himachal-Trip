"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Camera,
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  FolderOpen,
  KeyRound,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Unlink,
  Users,
  Wallet,
} from "lucide-react";
import { PackageTracker } from "@/components/winter/package-tracker";
import { GroupWalletCard } from "@/components/expenses/group-wallet-card";
import type { PackageTrackerSummary } from "@/lib/services/package-installments";
import type { DriveStatusDTO } from "@/lib/services/google-drive";
import type { GroupWalletSummary } from "@/lib/services/wallet";
import { Badge } from "@/components/ui/badge";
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
  walletSummary,
  expenseCount,
  initialDriveStatus,
  photoCount,
  driveNotice,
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
  walletSummary: GroupWalletSummary;
  expenseCount: number;
  initialDriveStatus: DriveStatusDTO;
  photoCount: number;
  driveNotice?: { type: "success" | "error"; message: string } | null;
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
  const [driveStatus, setDriveStatus] =
    useState<DriveStatusDTO>(initialDriveStatus);
  const [driveFolderName, setDriveFolderName] = useState(
    initialDriveStatus.rootFolderName
  );
  const [savingDrive, setSavingDrive] = useState(false);
  const [disconnectDriveConfirmOpen, setDisconnectDriveConfirmOpen] =
    useState(false);
  const [copiedDriveLink, setCopiedDriveLink] = useState(false);

  const handleSaveDriveSettings = async (patch?: {
    isPublicAccess?: boolean;
    allowMemberUploads?: boolean;
    rootFolderName?: string;
  }) => {
    setSavingDrive(true);
    try {
      const res = await fetch("/api/drive/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: trip.id,
          ...patch,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not update Drive settings");
      }
      setDriveStatus(json.drive);
      setDriveFolderName(json.drive.rootFolderName);
      toast.success("Google Drive settings updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingDrive(false);
    }
  };

  const handleDisconnectDrive = async () => {
    setSavingDrive(true);
    try {
      const res = await fetch(
        `/api/drive/settings?tripId=${encodeURIComponent(trip.id)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not disconnect Google Drive");
      }
      setDriveStatus((prev) => ({
        ...prev,
        connected: false,
        connectedEmail: null,
        rootFolderId: null,
        rootFolderUrl: null,
      }));
      setDisconnectDriveConfirmOpen(false);
      toast.success("Google Drive disconnected");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Disconnect failed");
    } finally {
      setSavingDrive(false);
    }
  };

  const handleCopyDriveAlbum = async () => {
    if (!driveStatus.rootFolderUrl) return;
    await navigator.clipboard.writeText(driveStatus.rootFolderUrl);
    setCopiedDriveLink(true);
    toast.success("Public Google Drive link copied!");
    setTimeout(() => setCopiedDriveLink(false), 2000);
  };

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

      {/* Shared Group Wallet Controls */}
      <GroupWalletCard initialSummary={walletSummary} isSuperAdmin />

      {/* Package Price Installments Control */}
      <PackageTracker initialSummary={packageTracker} isSuperAdmin />

      {/* Google Drive Photo Album Integration */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Badge variant={driveStatus.connected ? "success" : "outline"}>
                {driveStatus.connected ? "Connected" : "Not Connected"}
              </Badge>
              <Badge variant="secondary">{photoCount} Uploaded Photos</Badge>
            </div>
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              Google Drive Trip Photo Album
            </CardTitle>
            <CardDescription>
              Connect your Google Drive once. Every member&apos;s uploads
              automatically go inside{" "}
              <strong>{driveStatus.rootFolderName}/&lt;Member Name&gt;</strong>.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/photos">Open Trip Photos</Link>
            </Button>
            {driveStatus.connected ? (
              <>
                <Button asChild size="sm" variant="outline">
                  <a href={`/api/drive/connect?tripId=${encodeURIComponent(trip.id)}`}>
                    Reconnect Drive
                  </a>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={savingDrive}
                  onClick={() => setDisconnectDriveConfirmOpen(true)}
                >
                  <Unlink className="h-4 w-4" />
                  Disconnect Drive
                </Button>
              </>
            ) : driveStatus.oauthConfigured ? (
              <Button asChild size="sm">
                <a href={`/api/drive/connect?tripId=${encodeURIComponent(trip.id)}`}>
                  <FolderOpen className="h-4 w-4" />
                  Connect Google Drive
                </a>
              </Button>
            ) : (
              <Button type="button" size="sm" disabled>
                <FolderOpen className="h-4 w-4" />
                Connect Google Drive
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {driveNotice && (
            <div
              className={
                driveNotice.type === "success"
                  ? "rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-200"
                  : "rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-medium text-rose-800 dark:text-rose-200"
              }
            >
              {driveNotice.message}
            </div>
          )}

          {!driveStatus.oauthConfigured && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/80 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200">
              <code>GOOGLE_CLIENT_ID</code> and{" "}
              <code>GOOGLE_CLIENT_SECRET</code> are not configured in server
              environment variables yet.
            </div>
          )}

          {driveStatus.connected && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border)] bg-white/60 dark:bg-slate-900/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Connected Google Account
                  </p>
                  <p className="text-sm font-bold truncate">
                    {driveStatus.connectedEmail || "Google Drive Authorized"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {driveStatus.rootFolderUrl && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleCopyDriveAlbum}
                      >
                        {copiedDriveLink ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                        Copy Public Link
                      </Button>
                      <Button asChild size="sm" variant="secondary">
                        <a
                          href={driveStatus.rootFolderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="h-4 w-4" />
                          Open Folder
                        </a>
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-white/60 dark:bg-slate-900/50 p-3.5">
                  <div className="pr-3">
                    <p className="text-sm font-semibold">
                      Public View Folder Access
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Anyone with the Drive folder link can view photos
                    </p>
                  </div>
                  <Switch
                    disabled={savingDrive}
                    checked={driveStatus.isPublicAccess}
                    onCheckedChange={(checked) =>
                      handleSaveDriveSettings({ isPublicAccess: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-white/60 dark:bg-slate-900/50 p-3.5">
                  <div className="pr-3">
                    <p className="text-sm font-semibold">
                      Allow Members to Upload
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Each traveler uploads into their own named folder
                    </p>
                  </div>
                  <Switch
                    disabled={savingDrive}
                    checked={driveStatus.allowMemberUploads}
                    onCheckedChange={(checked) =>
                      handleSaveDriveSettings({ allowMemberUploads: checked })
                    }
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="drive-root-folder">Root Drive Folder Name</Label>
                  <Input
                    id="drive-root-folder"
                    value={driveFolderName}
                    onChange={(e) => setDriveFolderName(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingDrive || !driveFolderName.trim()}
                  onClick={() =>
                    handleSaveDriveSettings({
                      rootFolderName: driveFolderName.trim(),
                    })
                  }
                >
                  <Save className="h-4 w-4" />
                  Save Folder Name
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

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

      <Dialog
        open={disconnectDriveConfirmOpen}
        onOpenChange={setDisconnectDriveConfirmOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disconnect Google Drive?</DialogTitle>
            <DialogDescription>
              Members will not be able to upload new photos until you reconnect
              a Google Drive account. Existing photos already saved inside{" "}
              <strong>{driveStatus.rootFolderName}</strong> will remain safe in
              your Google Drive.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDisconnectDriveConfirmOpen(false)}
              disabled={savingDrive}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDisconnectDrive}
              disabled={savingDrive}
            >
              {savingDrive ? "Disconnecting..." : "Yes, Disconnect Drive"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
