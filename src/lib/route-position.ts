import type { RouteSegment } from "./car-routes";
import type { Coordinates } from "./places";

const metersPerDegree = Math.PI * 6_371_008.8 / 180;

function offset(from: Coordinates, to: Coordinates) {
  const east = (to.lon - from.lon) * metersPerDegree * Math.cos((from.lat + to.lat) * Math.PI / 360);
  return [east, (to.lat - from.lat) * metersPerDegree] as const;
}

export function measureVertices(coordinates: Coordinates[], start: number, distance: number | null) {
  let length = 0;
  const offsets = coordinates.map((point, index) => {
    if (index) length += Math.hypot(...offset(coordinates[index - 1], point));
    return length;
  });
  const useProvider = distance !== null && length > 0 && distance > 0;
  return {
    vertexDistancesMeters: offsets.map((value) => start + (useProvider ? value / length * distance : value)),
    distanceBasis: useProvider ? "provider_segment" as const : "geometry_estimate" as const,
  };
}

function projectCandidates(point: Coordinates, segments: RouteSegment[], tolerance: number) {
  const candidates: { distanceMeters: number; offsetMeters: number; heading: number; group: number; facility: number | null }[] = [];
  for (const segment of segments) {
    for (let i = 1; i < segment.coordinates.length; i++) {
      const from = segment.coordinates[i - 1];
      const [x, y] = offset(from, segment.coordinates[i]);
      const lengthSquared = x * x + y * y;
      if (!lengthSquared) continue;
      const [px, py] = offset(from, point);
      const fraction = Math.min(1, Math.max(0, (px * x + py * y) / lengthSquared));
      const offsetMeters = Math.hypot(px - x * fraction, py - y * fraction);
      if (offsetMeters > tolerance) continue;
      const start = segment.vertexDistancesMeters[i - 1];
      candidates.push({
        offsetMeters, distanceMeters: start + (segment.vertexDistancesMeters[i] - start) * fraction,
        heading: (Math.atan2(x, y) * 180 / Math.PI + 360) % 360, group: segment.continuityGroup, facility: segment.facilityType,
      });
    }
  }
  return candidates;
}

export function nearestRouteEdge(point: Coordinates, segments: RouteSegment[]) {
  return projectCandidates(point, segments, Infinity).reduce<ReturnType<typeof projectCandidates>[number] | null>(
    (nearest, item) => nearest === null || item.offsetMeters < nearest.offsetMeters ? item : nearest, null);
}

export function projectRoutePosition(point: Coordinates, segments: RouteSegment[], tolerance: number) {
  const candidates = projectCandidates(point, segments, tolerance).sort((a, b) => a.offsetMeters - b.offsetMeters);
  const nearest = candidates[0];
  if (!nearest) return null;
  return candidates.some((item) => item.offsetMeters - nearest.offsetMeters <= 5
    && (item.group !== nearest.group || Math.abs(item.distanceMeters - nearest.distanceMeters) > 30))
    ? null : nearest.distanceMeters;
}

type PreviousFix = { distanceMeters: number; group: number; timestamp: number };

export function matchGpsPosition(point: Coordinates, segments: RouteSegment[], fix: {
  accuracy: number; heading: number | null; speed: number | null; timestamp: number; previous?: PreviousFix;
}) {
  if (!Number.isFinite(fix.accuracy) || fix.accuracy < 0 || fix.accuracy > 30) {
    return { status: "unconfirmed" } as const;
  }
  const age = fix.previous ? (fix.timestamp - fix.previous.timestamp) / 1000 : Infinity;
  const previous = age > 0 && age <= 10 ? fix.previous : undefined;
  const moving = fix.speed !== null && Number.isFinite(fix.speed) && fix.speed >= 1;
  const heading = moving && fix.heading !== null && Number.isFinite(fix.heading)
    && fix.heading >= 0 && fix.heading < 360 ? fix.heading : null;
  const tolerance = Math.min(30, Math.max(12, fix.accuracy * 1.5));
  const nearby = projectCandidates(point, segments, tolerance);
  const ranked = nearby.flatMap((candidate) => {
    const angle = heading === null ? 0 : Math.abs((candidate.heading - heading + 540) % 360 - 180);
    const delta = previous ? candidate.distanceMeters - previous.distanceMeters : 0;
    const maxAdvance = Math.max(35, (moving ? fix.speed ?? 0 : 12) * Math.min(age, 10) + 25);
    if (angle > 75 || (previous && (candidate.group !== previous.group || delta < -18 || delta > maxAdvance))) return [];
    return [{ ...candidate, score: candidate.offsetMeters + angle * .22 + Math.max(0, -delta) * .4 }];
  }).sort((a, b) => a.score - b.score);
  const best = ranked[0];
  if (!best) return { status: nearby.length ? "uncertain" : "unconfirmed" } as const;
  const ambiguous = ranked.some((candidate) => candidate.score - best.score <= Math.max(6, fix.accuracy * .5)
    && (candidate.group !== best.group || Math.abs(candidate.distanceMeters - best.distanceMeters) > Math.max(20, fix.accuracy)));
  if (ambiguous || best.offsetMeters > Math.max(8, fix.accuracy)) return { status: "uncertain" } as const;
  return { status: "verified", distanceMeters: best.distanceMeters, group: best.group, timestamp: fix.timestamp } as const;
}

export function coordinateGapMeters(from: Coordinates, to: Coordinates) {
  return Math.hypot(...offset(from, to));
}

export function coordinateHeading(from: Coordinates, to: Coordinates) {
  const [x, y] = offset(from, to);
  return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
}

export function headingGap(a: number, b: number) {
  return Math.abs((a - b + 540) % 360 - 180);
}
