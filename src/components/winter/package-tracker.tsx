"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Check, CheckCircle2, Clock, IndianRupee } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PackageTrackerSummary } from "@/lib/services/package-installments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function PackageTracker({
  initialSummary,
  isSuperAdmin = false,
  onUpdated,
}: {
  initialSummary: PackageTrackerSummary;
  isSuperAdmin?: boolean;
  onUpdated?: (next: PackageTrackerSummary) => void;
}) {
  const [summary, setSummary] = useState<PackageTrackerSummary>(initialSummary);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Keep synced if parent receives live SSE updates
  React.useEffect(() => {
    setSummary(initialSummary);
  }, [initialSummary]);

  const firstPendingStep =
    summary.installments.find((i) => !i.isPaid)?.stepNumber ?? null;

  const handleToggle = async (installmentId: string, nextPaid: boolean) => {
    setBusyId(installmentId);
    try {
      const res = await fetch("/api/package", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: summary.tripId,
          installmentId,
          isPaid: nextPaid,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update installment");
      }
      setSummary(data);
      onUpdated?.(data);
      toast.success(
        nextPaid
          ? "Installment marked as DONE!"
          : "Installment marked as Pending"
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Badge variant="secondary">
                <IndianRupee className="h-3 w-3" />
                Package Price Tracking
              </Badge>
              <Badge
                variant={
                  summary.remainingRupees === 0 ? "success" : "outline"
                }
              >
                {summary.paidPercentage}% Paid
              </Badge>
            </div>
            <CardTitle className="text-xl sm:text-2xl">
              Himachal Trip Package — ₹
              {summary.totalRupees.toLocaleString("en-IN")}/-
            </CardTitle>
            <CardDescription className="mt-1">
              Paid:{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">
                ₹{summary.paidRupees.toLocaleString("en-IN")}
              </strong>{" "}
              • Remaining:{" "}
              <strong className="text-amber-600 dark:text-amber-400">
                ₹{summary.remainingRupees.toLocaleString("en-IN")}
              </strong>
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Horizontal 4-Step Progress Stepper */}
        <div className="px-2 sm:px-6 pt-1">
          <div className="flex items-center justify-between">
            {summary.installments.map((inst, idx) => {
              const isDone = inst.isPaid;
              const isCurrent = !isDone && inst.stepNumber === firstPendingStep;
              const prevPaid =
                idx > 0 ? summary.installments[idx - 1].isPaid : false;

              return (
                <React.Fragment key={inst.id}>
                  {idx > 0 && (
                    <div
                      className={cn(
                        "h-1 flex-1 mx-1.5 sm:mx-3 rounded-full transition-colors duration-300",
                        prevPaid && (isDone || isCurrent)
                          ? "bg-blue-500"
                          : "bg-slate-200 dark:bg-slate-800"
                      )}
                    />
                  )}
                  <div className="flex flex-col items-center">
                    <div
                      aria-label={`${inst.label}: ${
                        isDone ? "Done" : isCurrent ? "Next pending" : "Pending"
                      }`}
                      className={cn(
                        "flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-sm font-bold transition-all duration-300",
                        isDone
                          ? "bg-blue-500 text-white shadow-md shadow-blue-500/25"
                          : isCurrent
                          ? "border-[3px] border-blue-500 bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                      )}
                    >
                      {isDone ? (
                        <Check className="h-5 w-5 stroke-[2.75]" />
                      ) : (
                        inst.stepNumber
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* 4 Installment Breakdown Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {summary.installments.map((inst) => {
            const isCurrent =
              !inst.isPaid && inst.stepNumber === firstPendingStep;

            return (
              <div
                key={inst.id}
                className={cn(
                  "rounded-2xl border p-4 space-y-3 transition-all",
                  inst.isPaid
                    ? "border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25"
                    : isCurrent
                    ? "border-blue-400 dark:border-blue-700 bg-sky-50/80 dark:bg-sky-950/30"
                    : "border-[var(--border)] bg-white/60 dark:bg-slate-900/45"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    {inst.label}
                  </span>
                  <Badge variant={inst.isPaid ? "success" : "outline"}>
                    {inst.isPaid ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" /> DONE
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> Pending
                      </span>
                    )}
                  </Badge>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-extrabold tracking-tight">
                    ₹{inst.amountRupees.toLocaleString("en-IN")}
                  </span>
                  <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                    {inst.percentage}%
                  </span>
                </div>

                {isSuperAdmin && (
                  <Button
                    type="button"
                    size="sm"
                    variant={inst.isPaid ? "outline" : "default"}
                    disabled={busyId === inst.id}
                    className="w-full"
                    onClick={() => handleToggle(inst.id, !inst.isPaid)}
                  >
                    {busyId === inst.id
                      ? "Updating..."
                      : inst.isPaid
                      ? "Mark Pending"
                      : "Mark as Done"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
