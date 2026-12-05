import type { CarRoute } from "./car-routes";
import type { Coordinates } from "./places";

export type WeatherPoint = { label: string; coordinates: Coordinates; offsetSeconds: number };
export type Forecast = { issuedAt: string; validAt: string; temperature: number | null;
  probability: number | null; precipitationType: string | null; precipitationAmount: string | null };
export type RouteWeather = { retrievedAt: string; points: {
  grid: { nx: number; ny: number }; label: string; targetAt: string; status: "ok" | "no_data" | "failed" | "unconfirmed";
  forecast?: Forecast;
}[] };

const radians = Math.PI / 180;
const koreaOffset = 9 * 3600_000;
const hour = 3600_000;

export function forecastGrid({ lat, lon }: Coordinates) {
  const parallel1 = 30 * radians;
  const parallel2 = 60 * radians;
  const t = (latitude: number) => Math.tan(Math.PI / 4 + latitude / 2);
  const cone = Math.log(Math.cos(parallel1) / Math.cos(parallel2)) / Math.log(t(parallel2) / t(parallel1));
  const scale = 6371.00877 / 5 * (t(parallel1) ** cone * Math.cos(parallel1) / cone);
  const r0 = scale / t(38 * radians) ** cone;
  const r = scale / t(lat * radians) ** cone;
  const theta = (((lon - 126 + 540) % 360) - 180) * radians * cone;
  return { nx: Math.floor(r * Math.sin(theta) + 43.5), ny: Math.floor(r0 - r * Math.cos(theta) + 136.5) };
}

export function forecastCycle(now: number, previous = false) {
  // The hourly slots are 02, 05, …, 23 KST. Allow 15 minutes for API publication.
  const shifted = now + koreaOffset - 15 * 60_000;
  const issued = Math.floor((shifted - 2 * hour) / (3 * hour)) * (3 * hour) + 2 * hour - (previous ? 3 * hour : 0);
  const iso = new Date(issued).toISOString();
  return { base_date: iso.slice(0, 10).replaceAll("-", ""), base_time: iso.slice(11, 13) + "00" };
}

export function weatherPoints(route: CarRoute, origin: Coordinates, destination: Coordinates): WeatherPoint[] {
  const first = route.summaries.find((summary) => summary.option === route.source.option) ?? route.summaries[0];
  const length = route.segments.at(-1)?.vertexDistancesMeters.at(-1) ?? 0;
  const completeTimes = route.segments.every((segment) => segment.timeSeconds !== null);
  const points: WeatherPoint[] = [{ label: "출발지", coordinates: origin, offsetSeconds: 0 }];
  for (const fraction of length >= 80_000 ? [1 / 3, 2 / 3] : length >= 25_000 ? [.5] : []) {
    const target = length * fraction;
    let elapsed = 0;
    for (const segment of route.segments) {
      const end = segment.vertexDistancesMeters.at(-1) ?? 0;
      if (end >= target) {
        const index = segment.vertexDistancesMeters.findIndex((value) => value >= target);
        const coordinates = segment.coordinates[index];
        const start = segment.vertexDistancesMeters[0];
        if (coordinates) points.push({ label: `경로 주요 지점 ${points.length}`, coordinates,
          offsetSeconds: completeTimes && end > start ? elapsed + (target - start) / (end - start) * (segment.timeSeconds ?? 0)
            : first.timeSeconds * fraction });
        break;
      }
      elapsed += segment.timeSeconds ?? 0;
    }
  }
  points.push({ label: "목적지", coordinates: destination, offsetSeconds: first.timeSeconds });
  return points;
}
