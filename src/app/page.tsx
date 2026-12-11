import Link from "next/link";
import { Compass, Mountain, Snowflake } from "lucide-react";
import { getOptionalAccessContext, resolveActiveTrip } from "@/lib/auth-guards";
import { getLiveDestinationWeather } from "@/lib/weather";
import { getPackageTrackerSummary } from "@/lib/services/package-installments";
import { PublicHeader } from "@/components/winter/public-header";
import {
  FloatingSnowflakes,
  MountainBackdrop,
} from "@/components/winter/mountain-backdrop";
import { DestinationShowcase } from "@/components/winter/destination-cards";
import { PlacesToVisitSection } from "@/components/winter/places-to-visit-section";
import { PackageTracker } from "@/components/winter/package-tracker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const [ctx, trip, weatherBySlug] = await Promise.all([
    getOptionalAccessContext(),
    resolveActiveTrip().catch(() => null),
    getLiveDestinationWeather(),
  ]);
  const packageTracker = trip
    ? await getPackageTrackerSummary(trip.id).catch(() => null)
    : null;
  const hasActiveSession = Boolean(ctx);

  return (
    <div className="min-h-screen flex flex-col">
      <PublicHeader hasActiveSession={hasActiveSession} />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[var(--border)] bg-gradient-to-b from-sky-50/90 via-white/70 to-sky-100/60 dark:from-slate-950 dark:via-slate-900/90 dark:to-sky-950/40 pt-16 pb-28 sm:pt-24 sm:pb-36">
          <FloatingSnowflakes />
          <MountainBackdrop />

          <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
            <Badge variant="secondary" className="mb-5 px-3.5 py-1 text-xs">
              <Snowflake className="h-3.5 w-3.5 text-sky-500" />
              Winter Expedition • Manali • Sissu • Jispa • Sethan • Kasol
            </Badge>

            <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight sm:text-6xl pb-2">
              <span className="bg-gradient-to-br from-slate-900 via-blue-900 to-sky-700 dark:from-white dark:via-sky-200 dark:to-sky-400 bg-clip-text text-transparent">
                Welcome to Himachal Trip
              </span>{" "}
              <span>🏔️</span>
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-base sm:text-lg text-[var(--muted-foreground)] leading-relaxed">
              Prepare together for snow-draped valleys, high-altitude passes,
              and unforgettable winter trails across Himachal Pradesh.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              {hasActiveSession && (
                <>
                  <Button asChild size="lg">
                    <Link href="/checklist">Open My Checklist</Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href="/dashboard">Go to Dashboard</Link>
                  </Button>
                </>
              )}
              <Button asChild size="lg" variant={hasActiveSession ? "outline" : "default"}>
                <a href="#destinations">Explore 5 Destinations</a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#places-to-visit">Places to Visit</a>
              </Button>
            </div>
          </div>
        </section>

        {/* Destinations Section */}
        <section
          id="destinations"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-sky-600 dark:text-sky-400">
                Expedition Route
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
                Five Iconic Himachal Destinations
              </h2>
            </div>
            <p className="text-sm text-[var(--muted-foreground)] max-w-md">
              From Parvati pine valleys to 3,200 m Lahaul passes — pack accurately
              for every altitude and snow condition.
            </p>
          </div>

          <DestinationShowcase weatherBySlug={weatherBySlug} />
        </section>

        {/* Curated Places to Visit Section */}
        <section
          id="places-to-visit"
          className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8"
        >
          <PlacesToVisitSection />
        </section>

        {/* Package Price Tracking Section */}
        {packageTracker && (
          <section
            id="package-tracker"
            className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8"
          >
            <PackageTracker
              initialSummary={packageTracker}
              isSuperAdmin={Boolean(ctx?.isSuperAdmin)}
            />
          </section>
        )}
      </main>

      <footer className="border-t border-[var(--border)] py-6 text-center text-xs text-[var(--muted-foreground)]">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Mountain className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            Welcome to Himachal Trip — Collaborative Mountain Preparation
          </span>
          <span className="inline-flex items-center gap-1">
            <Compass className="h-3.5 w-3.5" />
            Manali • Sissu • Jispa • Sethan • Kasol
          </span>
        </div>
      </footer>
    </div>
  );
}
