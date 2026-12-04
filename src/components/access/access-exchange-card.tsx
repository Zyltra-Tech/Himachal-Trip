"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, MountainSnow } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function AccessExchangeCard({
  token,
  memberName,
  tripName,
  tripSubtitle,
}: {
  token: string;
  memberName: string;
  tripName: string;
  tripSubtitle: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(true);

  useEffect(() => {
    let active = true;
    const verify = async () => {
      try {
        const res = await fetch("/api/access/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (active) {
            setError(data.error || "Unable to verify private access link");
            setVerifying(false);
          }
          return;
        }
        if (active) {
          router.replace("/checklist");
          router.refresh();
        }
      } catch {
        if (active) {
          setError("Network error while opening your checklist");
          setVerifying(false);
        }
      }
    };

    verify();
    return () => {
      active = false;
    };
  }, [router, token]);

  return (
    <Card className="w-full max-w-md text-center">
      <CardHeader className="space-y-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-800 text-white shadow-lg">
          <MountainSnow className="h-6 w-6" />
        </div>
        <Badge variant="secondary" className="mx-auto w-fit">
          Private Member Access
        </Badge>
        <CardTitle className="text-2xl">Welcome, {memberName}! 🏔️</CardTitle>
        <CardDescription>
          {tripName}
          {tripSubtitle ? ` • ${tripSubtitle}` : ""}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {error ? (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 text-sm text-[var(--muted-foreground)]">
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                Opening your personal packing checklist...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Verified! Redirecting...
              </>
            )}
          </div>
        )}

        <form action="/api/access/verify" method="POST">
          <input type="hidden" name="token" value={token} />
          <Button type="submit" className="w-full">
            Continue to Checklist
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
