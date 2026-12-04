import { afterEach, describe, expect, it, vi } from "vitest";
import {
  describeWmoWeatherCode,
  getLiveDestinationWeather,
  parseOpenMeteoBatchResponse,
} from "@/lib/weather";

describe("Destination Live Weather", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("decodes WMO weather codes into human-friendly winter conditions", () => {
    expect(describeWmoWeatherCode(0)).toEqual({
      condition: "Clear sky",
      isSnowing: false,
    });
    expect(describeWmoWeatherCode(73)).toEqual({
      condition: "Snowfall",
      isSnowing: true,
    });
    expect(describeWmoWeatherCode(45)).toEqual({
      condition: "Mountain fog",
      isSnowing: false,
    });
  });

  it("parses batched Open-Meteo responses for all five Himachal destinations", () => {
    const sampleBatch = [
      { current: { temperature_2m: 4.2, apparent_temperature: 1.5, weather_code: 1, time: "2026-12-04T20:45" } },
      { current: { temperature_2m: -4.8, apparent_temperature: -9.1, weather_code: 71, time: "2026-12-04T20:45" } },
      { current: { temperature_2m: -8.6, apparent_temperature: -13.0, weather_code: 75, time: "2026-12-04T20:45" } },
      { current: { temperature_2m: -2.4, apparent_temperature: -5.9, weather_code: 2, time: "2026-12-04T20:45" } },
      { current: { temperature_2m: 7.3, apparent_temperature: 5.8, weather_code: 0, time: "2026-12-04T20:45" } },
    ];

    const parsed = parseOpenMeteoBatchResponse(sampleBatch);
    expect(parsed.manali.temperatureC).toBe(4.2);
    expect(parsed.manali.condition).toBe("Mainly clear");
    expect(parsed.sissu.temperatureC).toBe(-4.8);
    expect(parsed.sissu.isSnowing).toBe(true);
    expect(parsed.jispa.temperatureC).toBe(-8.6);
    expect(parsed.sethan.temperatureC).toBe(-2.4);
    expect(parsed.kasol.temperatureC).toBe(7.3);
  });

  it("falls back gracefully to empty object when weather API is unavailable", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("Network offline")
    );
    const result = await getLiveDestinationWeather();
    expect(result).toEqual({});
  });
});
