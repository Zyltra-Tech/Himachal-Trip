"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Save, Settings, Snowflake, SunMoon } from "lucide-react";
import { useWinterPreferences } from "@/components/providers/app-providers";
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
import { Switch } from "@/components/ui/switch";

export function SettingsManager({
  isSuperAdmin,
  initialAppSettings,
}: {
  isSuperAdmin: boolean;
  initialAppSettings: {
    siteName: string;
    snowfallDefaultEnabled: boolean;
    realtimeSyncIntervalMs: number;
    maintenanceMode: boolean;
  };
}) {
  const { theme, setTheme, snowfallEnabled, setSnowfallEnabled } =
    useWinterPreferences();

  const [siteName, setSiteName] = useState(initialAppSettings.siteName);
  const [snowfallDefaultEnabled, setSnowfallDefaultEnabled] = useState(
    initialAppSettings.snowfallDefaultEnabled
  );
  const [realtimeSyncIntervalMs, setRealtimeSyncIntervalMs] = useState(
    String(initialAppSettings.realtimeSyncIntervalMs)
  );
  const [saving, setSaving] = useState(false);

  const saveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteName,
          snowfallDefaultEnabled,
          realtimeSyncIntervalMs: Number(realtimeSyncIntervalMs),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not save application settings");
      }
      toast.success("Application settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
          <Settings className="h-7 w-7 text-sky-600 dark:text-sky-400" />
          Application Settings
        </h1>
        <p className="text-sm text-[var(--muted-foreground)] mt-1">
          Personalize your winter interface preferences
          {isSuperAdmin ? " and manage global application behavior." : "."}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Appearance &amp; Motion Preferences</CardTitle>
          <CardDescription>
            Saved to your device. Reduced-motion accessibility preferences are
            always respected automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-[var(--border)] p-4">
            <div className="flex items-center gap-3">
              <SunMoon className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <div>
                <p className="text-sm font-semibold">Dark Alpine Theme</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Switch between Snow White Day and Navy Night modes
                </p>
              </div>
            </div>
            <Switch
              checked={theme === "dark"}
              onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--border)] p-4">
            <div className="flex items-center gap-3">
              <Snowflake className="h-5 w-5 text-sky-500" />
              <div>
                <p className="text-sm font-semibold">Animated Snowfall</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Lightweight canvas snowfall across pages
                </p>
              </div>
            </div>
            <Switch
              checked={snowfallEnabled}
              onCheckedChange={setSnowfallEnabled}
            />
          </div>
        </CardContent>
      </Card>

      {isSuperAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>Global Application Configuration</CardTitle>
            <CardDescription>
              Super Admin controls for branding and real-time sync intervals.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveGlobalSettings} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="site-name">Application Title</Label>
                <Input
                  id="site-name"
                  required
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sync-interval">
                  Fallback Refresh Interval (ms)
                </Label>
                <Input
                  id="sync-interval"
                  type="number"
                  min={5000}
                  max={120000}
                  step={1000}
                  required
                  value={realtimeSyncIntervalMs}
                  onChange={(e) => setRealtimeSyncIntervalMs(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[var(--border)] p-4">
                <div>
                  <p className="text-sm font-semibold">
                    Default Snowfall Enabled
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Initial snowfall preference for new visitors
                  </p>
                </div>
                <Switch
                  checked={snowfallDefaultEnabled}
                  onCheckedChange={setSnowfallDefaultEnabled}
                />
              </div>

              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Saving Settings..." : "Save Global Settings"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
