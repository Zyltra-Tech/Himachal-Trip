import { HIMACHAL_DESTINATIONS } from "@/lib/destinations";

export interface DestinationWeather {
  temperatureC: number;
  feelsLikeC: number;
  weatherCode: number;
  condition: string;
  isSnowing: boolean;
  observedAt: string;
}

export type WeatherBySlug = Record<string, DestinationWeather>;

export function describeWmoWeatherCode(code: number): {
  condition: string;
  isSnowing: boolean;
} {
  if (code === 0) return { condition: "Clear sky", isSnowing: false };
  if (code === 1) return { condition: "Mainly clear", isSnowing: false };
  if (code === 2) return { condition: "Partly cloudy", isSnowing: false };
  if (code === 3) return { condition: "Overcast", isSnowing: false };
  if (code === 45 || code === 48) {
    return { condition: "Mountain fog", isSnowing: false };
  }
  if (code >= 51 && code <= 67) {
    return { condition: "Cold rain", isSnowing: false };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: "Snowfall", isSnowing: true };
  }
  if (code >= 80 && code <= 82) {
    return { condition: "Rain showers", isSnowing: false };
  }
  if (code >= 95) {
    return { condition: "Mountain storm", isSnowing: false };
  }
  return { condition: "Alpine weather", isSnowing: false };
}

interface OpenMeteoEntry {
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    weather_code?: number;
  };
}

export function parseOpenMeteoBatchResponse(
  payload: unknown
): WeatherBySlug {
  const list: OpenMeteoEntry[] = Array.isArray(payload)
    ? (payload as OpenMeteoEntry[])
    : payload && typeof payload === "object"
    ? [payload as OpenMeteoEntry]
    : [];

  const result: WeatherBySlug = {};
  HIMACHAL_DESTINATIONS.forEach((dest, idx) => {
    const entry = list[idx];
    const current = entry?.current;
    if (
      current &&
      typeof current.temperature_2m === "number" &&
      Number.isFinite(current.temperature_2m)
    ) {
      const code =
        typeof current.weather_code === "number" ? current.weather_code : 0;
      const { condition, isSnowing } = describeWmoWeatherCode(code);
      result[dest.slug] = {
        temperatureC: Math.round(current.temperature_2m * 10) / 10,
        feelsLikeC:
          typeof current.apparent_temperature === "number"
            ? Math.round(current.apparent_temperature * 10) / 10
            : Math.round(current.temperature_2m * 10) / 10,
        weatherCode: code,
        condition,
        isSnowing,
        observedAt: current.time || new Date().toISOString(),
      };
    }
  });

  return result;
}

/**
 * Fetches live temperatures for Manali, Sissu, Jispa, Sethan, and Kasol
 * in one batched Open-Meteo call with 15-minute caching and safe offline fallback.
 */
export async function getLiveDestinationWeather(): Promise<WeatherBySlug> {
  try {
    const latitudes = HIMACHAL_DESTINATIONS.map((d) => d.latitude).join(",");
    const longitudes = HIMACHAL_DESTINATIONS.map((d) => d.longitude).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitudes}&longitude=${longitudes}&current=temperature_2m,apparent_temperature,weather_code&timezone=Asia%2FKolkata`;

    const res = await fetch(url, {
      next: { revalidate: 900 },
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok) {
      return {};
    }

    const data: unknown = await res.json();
    return parseOpenMeteoBatchResponse(data);
  } catch {
    return {};
  }
}
