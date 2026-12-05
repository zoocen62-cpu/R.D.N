import "server-only";
import { forecastCycle, forecastGrid, type Forecast, type RouteWeather, type WeatherPoint } from "../route-weather";
import { requestWeather } from "./clients";
import { record } from "./upstream";

const precipitationTypes: Record<string, string> = { "0": "없음", "1": "비", "2": "비·눈", "3": "눈", "4": "소나기" };

function time(date: unknown, hour: unknown) {
  if (typeof date !== "string" || typeof hour !== "string" || !/^\d{8}$/.test(date) || !/^\d{4}$/.test(hour)) return null;
  const value = Date.parse(`${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}T${hour.slice(0, 2)}:${hour.slice(2)}:00+09:00`);
  return Number.isFinite(value) ? new Date(value).toISOString() : null;
}

function number(value: string | undefined, min: number, max: number) {
  if (!value || !/^-?\d+(\.\d+)?$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

export function readForecasts(payload: unknown, grid: { nx: number; ny: number }) {
  const items = record(record(record(record(payload)?.response)?.body)?.items)?.item;
  const records = new Map<string, { issuedAt: string; validAt: string; fields: Map<string, string> }>();
  if (!Array.isArray(items)) return [];
  for (const item of items) {
    const row = record(item);
    if (!row || Number(row.nx) !== grid.nx || Number(row.ny) !== grid.ny || typeof row.category !== "string"
      || !["TMP", "POP", "PTY", "PCP"].includes(row.category) || !["string", "number"].includes(typeof row.fcstValue)) continue;
    const issuedAt = time(row.baseDate, row.baseTime);
    const validAt = time(row.fcstDate, row.fcstTime);
    if (!issuedAt || !validAt || validAt < issuedAt) continue;
    const key = issuedAt + validAt;
    const slot = records.get(key) ?? { issuedAt, validAt, fields: new Map<string, string>() };
    slot.fields.set(row.category, String(row.fcstValue).trim());
    records.set(key, slot);
  }
  return [...records.values()].map(({ issuedAt, validAt, fields }): Forecast => {
    const raw = fields.get("PCP");
    const numericAmount = number(raw, 0, 1_000);
    const precipitationAmount = raw && /^(강수\s*없음|\d+(\.\d+)?\s*mm(\s*(미만|이상|~\s*\d+(\.\d+)?\s*mm))?)$/.test(raw)
      ? raw : numericAmount !== null ? `${numericAmount} mm` : null;
    return { issuedAt, validAt, temperature: number(fields.get("TMP"), -100, 100), probability: number(fields.get("POP"), 0, 100),
      precipitationType: precipitationTypes[fields.get("PTY") ?? ""] ?? null, precipitationAmount };
  }).filter((slot) => [slot.temperature, slot.probability, slot.precipitationType, slot.precipitationAmount].some((value) => value !== null));
}

async function load(grid: ReturnType<typeof forecastGrid>, now: number) {
  for (const previous of [false, true]) {
    const result = await requestWeather({ ...forecastCycle(now, previous),
      nx: String(grid.nx), ny: String(grid.ny), numOfRows: 350 }, false, "getVilageFcst");
    if ("configuration" in result) return { status: "unconfirmed" as const, slots: [] };
    if (result.observation.status === "ok") {
      const slots = readForecasts(result.data, grid);
      return { status: slots.length ? "ok" as const : "unconfirmed" as const, slots };
    }
    if (result.observation.status !== "no_data") return { status: "failed" as const, slots: [] };
  }
  return { status: "no_data" as const, slots: [] };
}

export async function routeForecast(points: WeatherPoint[], now = Date.now()): Promise<RouteWeather> {
  const grids = new Map<string, ReturnType<typeof load>>();
  return { retrievedAt: new Date(now).toISOString(), points: await Promise.all(points.map(async (point) => {
    const grid = forecastGrid(point.coordinates);
    const key = `${grid.nx}:${grid.ny}`;
    const target = now + point.offsetSeconds * 1000;
    const targetAt = new Date(target).toISOString();
    if (grid.nx < 1 || grid.nx > 149 || grid.ny < 1 || grid.ny > 253) return { grid, label: point.label, targetAt, status: "unconfirmed" };
    const existing = grids.get(key) ?? load(grid, now);
    grids.set(key, existing);
    const { status, slots } = await existing;
    const forecast = slots.filter((item) => Math.abs(Date.parse(item.validAt) - target) <= 60 * 60_000)
      .sort((a, b) => Math.abs(Date.parse(a.validAt) - target) - Math.abs(Date.parse(b.validAt) - target))[0];
    return { grid, label: point.label, targetAt, status: forecast ? "ok" : status === "ok" ? "no_data" : status, forecast };
  })) };
}
