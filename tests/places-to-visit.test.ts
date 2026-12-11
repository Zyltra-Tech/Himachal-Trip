import { describe, expect, it } from "vitest";
import { PLACE_REGIONS, PLACES_TO_VISIT } from "@/lib/places-to-visit";

describe("Places to Visit Catalog", () => {
  it("contains all 13 spots grouped across Jibhi, Shoja, Tirthan Valley, and Manali with valid links", () => {
    expect(PLACE_REGIONS.map((r) => r.name)).toEqual([
      "Jibhi",
      "Shoja",
      "Tirthan Valley",
      "Manali",
    ]);
    expect(PLACES_TO_VISIT).toHaveLength(13);

    for (const place of PLACES_TO_VISIT) {
      expect(place.mapsFallbackUrl.startsWith("https://")).toBe(true);
      if (place.locationUrl !== null) {
        expect(place.locationUrl.startsWith("https://share.google/")).toBe(
          true
        );
      }
    }

    const raghupur = PLACES_TO_VISIT.find((p) => p.name === "Raghupur Fort");
    expect(raghupur?.highlights).toHaveLength(2);
    const sarchi = PLACES_TO_VISIT.find((p) => p.name === "Sarchi Village");
    expect(sarchi?.locationUrl).toBeNull();
  });
});
