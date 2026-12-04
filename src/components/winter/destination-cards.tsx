import Image from "next/image";
import {
  Compass,
  Mountain,
  Snowflake,
  ThermometerSnowflake,
} from "lucide-react";
import { HIMACHAL_DESTINATIONS } from "@/lib/destinations";
import type { WeatherBySlug } from "@/lib/weather";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export function DestinationShowcase({
  compact = false,
  weatherBySlug = {},
}: {
  compact?: boolean;
  weatherBySlug?: WeatherBySlug;
}) {
  return (
    <div
      className={
        compact
          ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
          : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
      }
    >
      {HIMACHAL_DESTINATIONS.map((dest) => {
        const live = weatherBySlug[dest.slug];

        return (
          <Card
            key={dest.slug}
            className="group overflow-hidden hover:-translate-y-1 hover:shadow-xl transition-all duration-300"
          >
            <div
              className={
                compact
                  ? "relative h-36 w-full overflow-hidden"
                  : "relative h-52 w-full overflow-hidden"
              }
            >
              <Image
                src={dest.image}
                alt={`${dest.name}, ${dest.region} winter landscape`}
                fill
                sizes={
                  compact
                    ? "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw"
                    : "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                }
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-1.5">
                <Badge className="bg-slate-950/70 text-sky-100 border-sky-300/30 backdrop-blur-md">
                  <Mountain className="h-3 w-3 text-sky-300" />
                  {dest.elevation}
                </Badge>

                {live && (
                  <Badge className="bg-slate-950/75 text-white border-emerald-400/40 backdrop-blur-md">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {live.isSnowing && (
                      <Snowflake className="h-3 w-3 text-sky-300" />
                    )}
                    <span>{live.temperatureC}°C</span>
                  </Badge>
                )}
              </div>

              <div className="absolute bottom-3 left-3 right-3 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                  {dest.region}
                </p>
                <h3 className="text-lg font-bold tracking-tight">
                  {dest.name}
                </h3>
              </div>
            </div>

            <div className={compact ? "p-3.5 space-y-2" : "p-5 space-y-3"}>
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
                <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-300">
                  <ThermometerSnowflake className="h-3.5 w-3.5 shrink-0" />
                  {live ? (
                    <span>
                      Live: {live.temperatureC}°C ({live.condition})
                    </span>
                  ) : (
                    <span>{dest.winterTemp}</span>
                  )}
                </span>
                {!compact && live && (
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    Feels {live.feelsLikeC}°C
                  </span>
                )}
                {!compact && !live && (
                  <span className="inline-flex items-center gap-1">
                    <Compass className="h-3.5 w-3.5" />
                    {dest.tagline}
                  </span>
                )}
              </div>

              {!compact && (
                <p className="text-sm text-[var(--muted-foreground)] leading-relaxed">
                  {dest.description}
                </p>
              )}

              <div className="rounded-xl bg-sky-50/90 dark:bg-slate-800/70 px-3 py-2 border border-sky-200/60 dark:border-sky-800/40">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                  Key Gear
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                  {dest.packingFocus}
                </p>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
