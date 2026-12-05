import type { CarRoute } from "./car-routes";
import type { DriveProgress, GpsFix } from "./live-navigation";
import { coordinateGapMeters, coordinateHeading, headingGap, nearestRouteEdge } from "./route-position";

export const departureThresholds = {
  accuracyMeters: 18,
  minimumSpeed: 2,
  minimumDistance: 35,
  protectedDistance: 75,
  protectedZone: 100,
  maximumGapMs: 6_000,
  minimumSampleMs: 1_000,
  evidenceWindowMs: 25_000,
  samples: 4,
  elapsedMs: 8_000,
  movedMeters: 35,
  protectedSamples: 6,
  protectedElapsedMs: 14_000,
  protectedMovedMeters: 75,
};

type Sample = { fix: GpsFix; offset: number; protectedZone: boolean };
export type DepartureEvidence = { samples: Sample[]; state: "uncertain" | "checking" | "confirmed" };
const empty: DepartureEvidence = { samples: [], state: "uncertain" };
const structureCodes = new Set([119, 120, 121, 122, 123, 124, 130]);

export function assessDeparture(route: CarRoute, fix: GpsFix, evidence: DepartureEvidence | null,
  lastMatch: DriveProgress["match"] | undefined): DepartureEvidence {
  const config = departureThresholds;
  if (fix.accuracy > config.accuracyMeters || (fix.speed !== null && fix.speed < config.minimumSpeed)) return empty;
  const nearest = nearestRouteEdge(fix, route.segments);
  if (!nearest) return empty;
  const protectedZone = [3, 4, 5].includes(nearest.facility ?? -1) || route.points.some((point) =>
    (point.code !== null && structureCodes.has(point.code) || point.turn.maneuver !== null)
    && (coordinateGapMeters(point.coordinates, fix) < config.protectedZone
      || (point.continuityGroup === lastMatch?.group && point.distanceAlongRouteMeters !== null && lastMatch
        && Math.abs(point.distanceAlongRouteMeters - lastMatch.distanceMeters) < config.protectedZone
        && coordinateGapMeters(point.coordinates, fix) < 250)));
  const previous = evidence?.samples.at(-1);
  const elapsed = previous ? fix.timestamp - previous.fix.timestamp : 0;
  const separated = nearest.offsetMeters - fix.accuracy;
  if (separated < (protectedZone ? config.protectedDistance : config.minimumDistance)) return empty;
  const sample = { fix, offset: nearest.offsetMeters, protectedZone };
  const start = (): DepartureEvidence => ({ samples: [sample], state: "checking" });
  if (!previous || elapsed > config.maximumGapMs) return start();
  if (elapsed <= 0) return empty;
  const gap = coordinateGapMeters(previous.fix, fix);
  if (gap > elapsed * .06 + previous.fix.accuracy + fix.accuracy) return empty;
  if (gap > previous.fix.accuracy + fix.accuracy &&
    fix.heading !== null && headingGap(fix.heading, coordinateHeading(previous.fix, fix)) > 65) return start();
  if (nearest.offsetMeters < previous.offset - Math.max(10, fix.accuracy)) return start();
  if (elapsed < config.minimumSampleMs && evidence) return evidence;
  const cutoff = fix.timestamp - config.evidenceWindowMs;
  const samples = [...(evidence?.samples.filter((entry) => entry.fix.timestamp >= cutoff) ?? []), sample];
  const first = samples[0].fix;
  const moved = coordinateGapMeters(first, fix);
  const duration = fix.timestamp - first.timestamp;
  const strict = samples.some((entry) => entry.protectedZone);
  const heading = fix.heading ?? (moved > fix.accuracy + first.accuracy ? coordinateHeading(first, fix) : null);
  const parallel = heading !== null && Math.min(headingGap(heading, nearest.heading), headingGap(heading, (nearest.heading + 180) % 360)) < 25;
  const offsetIncreasing = nearest.offsetMeters - samples[0].offset >= 22;
  const strictEvidence = strict || (parallel && !offsetIncreasing);
  const checks = strictEvidence
    ? [config.protectedSamples, config.protectedElapsedMs, config.protectedMovedMeters] : [config.samples, config.elapsedMs, config.movedMeters];
  const motionConfirmed = moved >= checks[2] && moved * 1000 / duration >= config.minimumSpeed;
  const farFromParallel = !parallel || offsetIncreasing || separated >= config.protectedDistance;
  return { samples, state: samples.length >= checks[0] && duration >= checks[1] && motionConfirmed && farFromParallel
    ? "confirmed" : "checking" };
}
