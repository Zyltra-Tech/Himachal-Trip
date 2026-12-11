"use client";

import React, { useMemo, useState } from "react";
import {
  Castle,
  Coffee,
  Compass,
  Droplets,
  ExternalLink,
  Home,
  Landmark,
  MapPin,
  Trees,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PLACE_REGIONS,
  PLACES_TO_VISIT,
  type PlaceCategory,
  type PlaceRegionId,
} from "@/lib/places-to-visit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function getCategoryIcon(category: PlaceCategory) {
  switch (category) {
    case "Waterfall":
      return Droplets;
    case "Fort & Hike":
      return Castle;
    case "Café & Food":
      return Coffee;
    case "Heritage":
      return Landmark;
    case "Village":
      return Home;
    case "Nature":
    default:
      return Trees;
  }
}

function getRegionAccent(regionId: PlaceRegionId): string {
  switch (regionId) {
    case "jibhi":
      return "from-emerald-500 to-teal-600";
    case "shoja":
      return "from-sky-500 to-indigo-600";
    case "tirthan":
      return "from-cyan-500 to-blue-600";
    case "manali":
    default:
      return "from-blue-600 to-violet-600";
  }
}

export function PlacesToVisitSection({
  compactHeader = false,
}: {
  compactHeader?: boolean;
}) {
  const [selectedRegion, setSelectedRegion] = useState<PlaceRegionId | "all">(
    "all"
  );

  const countByRegion = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of PLACES_TO_VISIT) {
      counts[p.regionId] = (counts[p.regionId] ?? 0) + 1;
    }
    return counts;
  }, []);

  const visiblePlaces = useMemo(() => {
    if (selectedRegion === "all") return PLACES_TO_VISIT;
    return PLACES_TO_VISIT.filter((p) => p.regionId === selectedRegion);
  }, [selectedRegion]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge variant="secondary">
              <Compass className="h-3 w-3 text-sky-600 dark:text-sky-400" />
              Curated Trip Spots • {PLACES_TO_VISIT.length} Places
            </Badge>
          </div>
          <h2
            className={
              compactHeader
                ? "text-xl font-bold tracking-tight"
                : "text-2xl sm:text-3xl font-extrabold tracking-tight"
            }
          >
            Places to Visit
          </h2>
          <p className="text-sm text-[var(--muted-foreground)] mt-1">
            Waterfalls, heritage forts, villages &amp; cafés across Jibhi, Shoja,
            Tirthan Valley, and Manali with one-tap Google Maps links.
          </p>
        </div>
      </div>

      {/* Region Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedRegion("all")}
          className={cn(
            "rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold border transition-colors min-h-9",
            selectedRegion === "all"
              ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent shadow-sm"
              : "border-[var(--border)] bg-white/70 dark:bg-slate-900/50 hover:bg-sky-50 dark:hover:bg-slate-800"
          )}
        >
          All Spots ({PLACES_TO_VISIT.length})
        </button>
        {PLACE_REGIONS.map((region) => (
          <button
            key={region.id}
            type="button"
            onClick={() => setSelectedRegion(region.id)}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold border transition-colors min-h-9",
              selectedRegion === region.id
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent shadow-sm"
                : "border-[var(--border)] bg-white/70 dark:bg-slate-900/50 hover:bg-sky-50 dark:hover:bg-slate-800"
            )}
          >
            {region.name} ({countByRegion[region.id] ?? 0})
          </button>
        ))}
      </div>

      {/* Places Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {visiblePlaces.map((place) => {
          const CategoryIcon = getCategoryIcon(place.category);
          const href = place.locationUrl || place.mapsFallbackUrl;
          const isExactPin = Boolean(place.locationUrl);

          return (
            <Card
              key={place.id}
              className="overflow-hidden flex flex-col justify-between hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200"
            >
              <div>
                <div
                  className={cn(
                    "h-1.5 w-full bg-gradient-to-r",
                    getRegionAccent(place.regionId)
                  )}
                />
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary" className="text-[11px]">
                      {place.regionName} • #{place.orderInRegion}
                    </Badge>
                    <Badge variant="outline" className="text-[11px]">
                      <CategoryIcon className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                      {place.category}
                    </Badge>
                  </div>

                  <h3 className="text-base sm:text-lg font-extrabold tracking-tight">
                    {place.name}
                  </h3>

                  {place.highlights.length > 0 && (
                    <ul className="space-y-1">
                      {place.highlights.map((note) => (
                        <li
                          key={note}
                          className="text-xs text-[var(--muted-foreground)] flex items-start gap-1.5 leading-relaxed"
                        >
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-sky-500 shrink-0" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-1">
                <Button
                  asChild
                  size="sm"
                  variant={isExactPin ? "default" : "outline"}
                  className="w-full min-h-10"
                >
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    <MapPin className="h-4 w-4" />
                    {isExactPin ? "Open Google Location" : "Search on Google Maps"}
                    <ExternalLink className="h-3.5 w-3.5 ml-auto opacity-80" />
                  </a>
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
