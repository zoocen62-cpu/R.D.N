export const reroutePolicy = {
  minimumIntervalMs: 60_000,
  maxAutomatic: 3,
  maxManual: 3,
  timeoutMs: 30_000,
  rejoinSamples: 3,
  rejoinDurationMs: 4_000,
  manualStationarySpeedMps: .8,
  manualAnchorRadiusMeters: 18,
} as const;

export type RerouteMode = "auto" | "manual";
export type RerouteResult = { accepted: boolean; upstreamRequests: number | null };

export function rerouteAllowance(mode: RerouteMode, stats: { auto: number; manual: number; lastAt: number }, now: number) {
  const max = mode === "auto" ? reroutePolicy.maxAutomatic : reroutePolicy.maxManual;
  if (stats[mode] >= max) return "limited";
  if (now - stats.lastAt < reroutePolicy.minimumIntervalMs) return "cooldown";
  return "allowed";
}
