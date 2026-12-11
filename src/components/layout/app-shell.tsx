"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CheckSquare,
  Camera,
  Wallet,
  Users,
  History,
  Settings,
  ShieldCheck,
  MountainSnow,
  Sun,
  Moon,
  Snowflake,
  Menu,
  MapPin,
  X,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useWinterPreferences } from "@/components/providers/app-providers";

interface AppShellProps {
  children: React.ReactNode;
  actor: {
    name: string;
    role: "SUPER_ADMIN" | "MEMBER";
    hasMemberColumn: boolean;
  };
  tripName?: string;
}

export function AppShell({
  children,
  actor,
  tripName = "Welcome to Himachal Trip",
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme, snowfallEnabled, toggleSnowfall } =
    useWinterPreferences();

  const isSuperAdmin = actor.role === "SUPER_ADMIN";

  const navItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, adminOnly: false },
    { href: "/checklist", label: "Checklist", icon: CheckSquare, adminOnly: false },
    { href: "/expenses", label: "Expenses", icon: Wallet, adminOnly: false },
    { href: "/photos", label: "Trip Photos", icon: Camera, adminOnly: false },
    { href: "/places", label: "Places to Visit", icon: MapPin, adminOnly: false },
    {
      href: "/members",
      label: isSuperAdmin ? "Members & Links" : "Members",
      icon: Users,
      adminOnly: false,
    },
    { href: "/activity", label: "Activity History", icon: History, adminOnly: false },
    { href: "/settings", label: "Settings", icon: Settings, adminOnly: false },
    { href: "/admin", label: "Super Admin", icon: ShieldCheck, adminOnly: true },
  ].filter((item) => !item.adminOnly || isSuperAdmin);

  const mobileBottomItems = [
    { href: "/dashboard", label: "Home", icon: LayoutDashboard },
    { href: "/checklist", label: "Checklist", icon: CheckSquare },
    { href: "/expenses", label: "Expenses", icon: Wallet },
    { href: "/photos", label: "Photos", icon: Camera },
    { href: "/members", label: "Members", icon: Users },
  ];

  const handleSignOut = async () => {
    await fetch("/api/access/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  const renderLinks = (onNavigate?: () => void) => (
    <nav className="space-y-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
              active
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                : "text-[var(--muted-foreground)] hover:bg-sky-100/70 dark:hover:bg-slate-800/70 hover:text-[var(--foreground)]"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col lg:fixed lg:inset-y-0 z-20 border-r border-[var(--border)] bg-white/75 dark:bg-slate-950/75 backdrop-blur-xl">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-[var(--border)]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-800 text-white shadow-md">
            <MountainSnow className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <Link
              href="/dashboard"
              className="block truncate text-sm font-bold tracking-tight"
            >
              {tripName}
            </Link>
            <p className="text-[11px] text-[var(--muted-foreground)] truncate">
              Manali • Sissu • Jispa • Sethan • Kasol
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-5">
          {renderLinks()}
        </div>

        <div className="border-t border-[var(--border)] p-4 space-y-3">
          <div className="rounded-xl bg-sky-50/90 dark:bg-slate-900/80 p-3 border border-sky-200/60 dark:border-sky-800/40">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold truncate">{actor.name}</p>
              <Badge variant={isSuperAdmin ? "default" : "secondary"}>
                {isSuperAdmin ? "Super Admin" : "Member"}
              </Badge>
            </div>
            <p className="text-[11px] text-[var(--muted-foreground)] mt-1">
              {actor.hasMemberColumn
                ? "Private token session active"
                : "Administrative session active"}
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
            Exit Session
          </Button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-68 flex flex-col min-h-screen relative z-10">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--border)] bg-white/75 dark:bg-slate-950/75 backdrop-blur-xl px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Link
              href="/dashboard"
              className="flex lg:hidden items-center gap-2 font-bold text-sm truncate"
            >
              <MountainSnow className="h-5 w-5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="truncate">{tripName}</span>
            </Link>
            <span className="hidden lg:inline-flex text-xs font-medium text-[var(--muted-foreground)]">
              🏔️ Himachal Winter Expedition Workspace
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={toggleSnowfall}
              aria-label="Toggle snowfall animation"
              title={snowfallEnabled ? "Pause snowfall" : "Enable snowfall"}
            >
              <Snowflake
                className={cn(
                  "h-4 w-4",
                  snowfallEnabled
                    ? "text-sky-500"
                    : "text-[var(--muted-foreground)]"
                )}
              />
              <span className="hidden sm:inline">
                {snowfallEnabled ? "Snow On" : "Snow Off"}
              </span>
            </Button>

            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              title="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </Button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 w-72 bg-[var(--popover)] border-r border-[var(--border)] p-4 flex flex-col justify-between shadow-2xl">
              <div>
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--border)]">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <MountainSnow className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                    <span>{tripName}</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Close menu"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                {renderLinks(() => setMobileOpen(false))}
              </div>

              <div className="border-t border-[var(--border)] pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold truncate">
                    {actor.name}
                  </span>
                  <Badge variant={isSuperAdmin ? "default" : "secondary"}>
                    {isSuperAdmin ? "Super Admin" : "Member"}
                  </Badge>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full justify-start"
                  onClick={handleSignOut}
                >
                  <LogOut className="h-4 w-4" />
                  Exit Session
                </Button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-white/90 dark:bg-slate-950/90 backdrop-blur-xl px-2 py-1.5"
        >
          <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
            {mobileBottomItems.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition-colors",
                    active
                      ? "text-[var(--primary)] bg-sky-100/80 dark:bg-sky-900/40"
                      : "text-[var(--muted-foreground)]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
