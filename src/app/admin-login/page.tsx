"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AdminLoginPage() {
  const router = useRouter();
  const [accessKey, setAccessKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid administrative access key");
        setLoading(false);
        return;
      }

      toast.success("Super Admin session activated");
      router.push("/members");
      router.refresh();
    } catch {
      setError("Network error while verifying administrative key");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 relative z-10">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-800 text-white shadow-lg">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl">Super Admin Access</CardTitle>
          <CardDescription>
            Enter the server-configured administrative access key to manage trip
            members, generate WhatsApp links, and configure checklists.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="admin-key">Administrative Access Key</Label>
              <Input
                id="admin-key"
                type="password"
                required
                autoComplete="off"
                placeholder="Enter Super Admin access key"
                value={accessKey}
                onChange={(e) => setAccessKey(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  Enter Super Admin Console
                </>
              )}
            </Button>
          </form>

          <div className="mt-5 rounded-xl bg-sky-50/80 dark:bg-slate-900/70 p-3 text-xs text-[var(--muted-foreground)] border border-[var(--border)]">
            <strong>Trip Member?</strong> You do not need a password or login
            here. Open the private invitation link shared with you on WhatsApp.
          </div>

          <div className="mt-4 text-center">
            <Link
              href="/"
              className="text-xs text-[var(--muted-foreground)] hover:underline"
            >
              ← Back to Welcome to Himachal Trip
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
