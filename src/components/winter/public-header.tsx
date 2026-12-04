"use client";

import Link from "next/link";
import { MountainSnow, Moon, Snowflake, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWinterPreferences } from "@/components/providers/app-providers";
import { cn } from "@/lib/utils";

export function PublicHeader({
  hasActiveSession,
}: {
  hasActiveSession: boolean;
}) {
  const { theme, toggleTheme, snowfallEnabled, toggleSnowfall } =
    useWinterPreferences();

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-white/75 dark:bg-slate-950/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 font-bold">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-800 text-white shadow-sm">
            <MountainSnow className="h-5 w-5" />
          </div>
          <span className="text-sm sm:text-base tracking-tight">
            Welcome to Himachal Trip
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSnowfall}
            aria-label="Toggle snowfall"
            title={snowfallEnabled ? "Disable snowfall" : "Enable snowfall"}
          >
            <Snowflake
              className={cn(
                "h-4 w-4",
                snowfallEnabled ? "text-sky-500" : "text-slate-400"
              )}
            />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" />
            )}
          </Button>

          {hasActiveSession && (
            <Button asChild size="sm">
              <Link href="/checklist">Open Checklist</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
