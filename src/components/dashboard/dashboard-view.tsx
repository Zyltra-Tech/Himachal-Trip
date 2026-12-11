"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Camera,
  CheckSquare,
  FolderKanban,
  KeyRound,
  Package,
  Radio,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { useTripRealtime } from "@/hooks/use-trip-realtime";
import { DestinationShowcase } from "@/components/winter/destination-cards";
import { PlacesToVisitSection } from "@/components/winter/places-to-visit-section";
import { PackageTracker } from "@/components/winter/package-tracker";
import { GroupWalletCard } from "@/components/expenses/group-wallet-card";
import type { PackageTrackerSummary } from "@/lib/services/package-installments";
import type { GroupWalletSummary } from "@/lib/services/wallet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { TripProgressSummary } from "@/lib/progress";
import type { WeatherBySlug } from "@/lib/weather";

interface ActivityItem {
  id: string;
  actorName: string;
  action: string;
  description: string;
  categoryName: string | null;
  itemName: string | null;
  createdAt: string;
}

interface DashboardViewProps {
  initialData: {
    tripId: string;
    tripName: string;
    tripSubtitle: string | null;
    actorName: string;
    currentMemberId: string | null;
    isSuperAdmin: boolean;
    activeTokenCount: number;
    progress: TripProgressSummary;
    weatherBySlug?: WeatherBySlug;
    packageTracker: PackageTrackerSummary;
    walletSummary: GroupWalletSummary;
    recentActivities: ActivityItem[];
  };
}

export function DashboardView({ initialData }: DashboardViewProps) {
  const [progress, setProgress] = useState(initialData.progress);
  const [activities, setActivities] = useState(initialData.recentActivities);
  const [packageTracker, setPackageTracker] = useState(
    initialData.packageTracker
  );
  const [walletSummary, setWalletSummary] = useState(initialData.walletSummary);

  const syncDashboard = useCallback(async () => {
    try {
      const [boardRes, actRes, pkgRes, walletRes] = await Promise.all([
        fetch(`/api/checklist?tripId=${encodeURIComponent(initialData.tripId)}`),
        fetch(
          `/api/activities?tripId=${encodeURIComponent(initialData.tripId)}&limit=8`
        ),
        fetch(`/api/package?tripId=${encodeURIComponent(initialData.tripId)}`),
        fetch(`/api/wallet?tripId=${encodeURIComponent(initialData.tripId)}`),
      ]);
      if (boardRes.ok) {
        const boardData = await boardRes.json();
        setProgress(boardData.progress);
      }
      if (actRes.ok) {
        const actData = await actRes.json();
        setActivities(actData.activities);
      }
      if (pkgRes.ok) {
        const pkgData = await pkgRes.json();
        setPackageTracker(pkgData);
      }
      if (walletRes.ok) {
        const walletData = await walletRes.json();
        setWalletSummary(walletData);
      }
    } catch {
      // Silent background sync failure; next cycle retries
    }
  }, [initialData.tripId]);

  const realtimeStatus = useTripRealtime({
    tripId: initialData.tripId,
    onSyncNeeded: syncDashboard,
  });

  const myProgress = initialData.currentMemberId
    ? progress.members.find((m) => m.memberId === initialData.currentMemberId)
    : null;

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="glass-card rounded-2xl p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                <Sparkles className="h-3.5 w-3.5 text-sky-500" />
                {initialData.tripName}
              </Badge>
              <Badge
                variant={
                  realtimeStatus === "connected"
                    ? "success"
                    : realtimeStatus === "reconnecting"
                    ? "warning"
                    : "destructive"
                }
              >
                <Radio className="h-3 w-3" />
                {realtimeStatus === "connected"
                  ? "Connected"
                  : realtimeStatus === "reconnecting"
                  ? "Reconnecting..."
                  : "Offline"}
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome, {initialData.actorName} 🏔️
            </h1>
            <p className="text-sm text-[var(--muted-foreground)] max-w-2xl">
              {initialData.tripSubtitle ||
                "Manali • Sissu • Jispa • Sethan • Kasol"}{" "}
              — Track packing readiness across the whole crew in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href="/checklist">
                <CheckSquare className="h-4 w-4" />
                Open Checklist Matrix
              </Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link href="/expenses">
                <Wallet className="h-4 w-4" />
                Split Expenses
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/photos">
                <Camera className="h-4 w-4" />
                Trip Photos
              </Link>
            </Button>
            {initialData.isSuperAdmin && (
              <Button asChild variant="outline" size="lg">
                <Link href="/members">
                  <KeyRound className="h-4 w-4" />
                  Manage Members &amp; Links
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* Overall + Personal Progress Spotlight */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-white/75 dark:bg-slate-900/75 p-4 border border-[var(--border)]">
            <div className="flex items-center justify-between text-sm font-semibold mb-2">
              <span>Overall Trip Packing</span>
              <span className="text-sky-700 dark:text-sky-300">
                {progress.overallPercentage}% completed
              </span>
            </div>
            <Progress value={progress.overallPercentage} />
            <p className="text-xs text-[var(--muted-foreground)] mt-2">
              {progress.totalCompletedChecks} of {progress.totalPossibleChecks}{" "}
              total member-item checks completed
            </p>
          </div>

          {myProgress ? (
            <div className="rounded-xl bg-sky-50/90 dark:bg-sky-950/40 p-4 border border-sky-200/70 dark:border-sky-800/50">
              <div className="flex items-center justify-between text-sm font-semibold mb-2">
                <span>Your Personal Packing</span>
                <span className="text-sky-700 dark:text-sky-300">
                  {myProgress.percentage}% completed
                </span>
              </div>
              <Progress value={myProgress.percentage} />
              <p className="text-xs text-[var(--muted-foreground)] mt-2">
                {myProgress.packedItems} of {myProgress.totalItems} products
                packed in your bag
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-sky-50/90 dark:bg-sky-950/40 p-4 border border-sky-200/70 dark:border-sky-800/50">
              <div className="flex items-center justify-between text-sm font-semibold mb-1.5">
                <span>Super Admin Overview</span>
                <Badge>Read-only Observer</Badge>
              </div>
              <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
                You are signed in with the administrative key. Create members
                and share their private WhatsApp links from{" "}
                <Link
                  href="/members"
                  className="font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                >
                  Members &amp; Links
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Key Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Active Members
            </span>
            <Users className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold mt-2">
            {progress.totalActiveMembers}
          </p>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            With checklist columns
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Categories
            </span>
            <FolderKanban className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold mt-2">
            {progress.categories.length}
          </p>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            Organized packing groups
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
              Total Products
            </span>
            <Package className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold mt-2">
            {progress.totalItems}
          </p>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            Items per traveler
          </p>
        </Card>

        {initialData.isSuperAdmin ? (
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Active Links
              </span>
              <KeyRound className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold mt-2">
              {initialData.activeTokenCount}
            </p>
            <Link
              href="/members"
              className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline mt-1 inline-flex items-center gap-1"
            >
              Manage links <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>
        ) : (
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Trip Readiness
              </span>
              <CheckSquare className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold mt-2">
              {progress.overallPercentage}%
            </p>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              Group completion score
            </p>
          </Card>
        )}
      </div>

      {/* Category Quick Access & Member Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Checklist Categories</CardTitle>
              <CardDescription>
                Jump directly into any packing category
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/checklist">
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {progress.categories.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)] py-4 text-center">
                No categories created yet.
              </p>
            ) : (
              progress.categories.map((cat) => (
                <Link
                  key={cat.categoryId}
                  href={`/checklist?category=${encodeURIComponent(cat.categoryId)}`}
                  className="block rounded-xl border border-[var(--border)] bg-white/60 dark:bg-slate-900/50 p-3.5 hover:border-sky-400 transition-colors"
                >
                  <div className="flex items-center justify-between text-sm font-semibold mb-1.5">
                    <span>{cat.name}</span>
                    <span className="text-xs text-sky-700 dark:text-sky-300">
                      {cat.percentage}% ({cat.totalItems} items)
                    </span>
                  </div>
                  <Progress value={cat.percentage} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Member Progress</CardTitle>
            <CardDescription>
              Individual readiness across {progress.totalActiveMembers} travelers
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {progress.members.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)] py-4 text-center">
                No trip members added yet.
              </p>
            ) : (
              progress.members.map((member) => {
                const isMe = member.memberId === initialData.currentMemberId;
                return (
                  <div key={member.memberId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold flex items-center gap-1.5">
                        {member.name}
                        {isMe && (
                          <Badge variant="secondary" className="text-[10px] py-0">
                            You
                          </Badge>
                        )}
                      </span>
                      <span className="text-xs text-[var(--muted-foreground)]">
                        {member.packedItems}/{member.totalItems} (
                        {member.percentage}%)
                      </span>
                    </div>
                    <Progress value={member.percentage} />
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Group Shared Wallet */}
      <GroupWalletCard
        initialSummary={walletSummary}
        isSuperAdmin={initialData.isSuperAdmin}
        onUpdated={setWalletSummary}
      />

      {/* Package Price Tracking */}
      <PackageTracker
        initialSummary={packageTracker}
        isSuperAdmin={initialData.isSuperAdmin}
        onUpdated={setPackageTracker}
      />

      {/* Destinations Overview */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            Himachal Expedition Route
          </h2>
          <p className="text-xs text-[var(--muted-foreground)]">
            Five stops from Kullu &amp; Parvati valleys to Lahaul snow passes
          </p>
        </div>
        <DestinationShowcase
          compact
          weatherBySlug={initialData.weatherBySlug}
        />
      </div>

      {/* Curated Places to Visit */}
      <PlacesToVisitSection compactHeader />

      {/* Recent Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest updates across your trip</CardDescription>
            </div>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/activity">
              Full History <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {activities.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)] py-4 text-center">
              No activity recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {activities.map((act) => (
                <div
                  key={act.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                >
                  <div className="text-sm">
                    <span className="font-medium">{act.description}</span>
                    {act.categoryName && (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        {act.categoryName}
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs text-[var(--muted-foreground)] shrink-0">
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
