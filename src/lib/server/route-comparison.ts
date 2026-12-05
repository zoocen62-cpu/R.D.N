import "server-only";
import { createHash } from "node:crypto";
import { routeOptions, type CarRoute, type RouteComparison, type RouteOption, type RoutePoint, type RouteSegment, type TrafficRange } from "../car-routes";
import { lineFromGeoJson } from "../map-geometry";
import { readCoordinates, type Coordinates } from "../places";
import { coordinateGapMeters, measureVertices, projectRoutePosition } from "../route-position";
import { classifyTurn } from "../turn-types";
import { requestCarRoute } from "./clients";
import { record } from "./upstream";

function nonNegative(value: unknown): number | null {
  if ((typeof value !== "number" && typeof value !== "string") || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && String(value).trim() ? number : null;
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function trafficRanges(input: unknown, coordinateCount: number): TrafficRange[] {
  if (!Array.isArray(input)) return [];
  const ranges = Array.isArray(input[0]) ? input : [input];
  return ranges.flatMap((range) => {
    if (!Array.isArray(range) || range.length < 4) return [];
    const [startIndex, endIndex, congestion, speed] = range.slice(0, 4).map(nonNegative);
    if (startIndex === null || endIndex === null || congestion === null || speed === null
      || !Number.isInteger(startIndex) || !Number.isInteger(endIndex)
      || startIndex >= endIndex || endIndex >= coordinateCount) return [];
    const verification = Number.isInteger(congestion) && congestion >= 1 && congestion <= 4
      ? "documented" as const : "unconfirmed" as const;
    return [{ startIndex, endIndex, congestion, speed, verification }];
  });
}

function fingerprint(segments: RouteSegment[]) {
  const hash = createHash("sha256");
  let previous = "";
  for (const segment of segments) {
    const shape = segment.coordinates.map(({ lat, lon }) => `${lon.toFixed(6)},${lat.toFixed(6)}`);
    if (previous && previous !== shape[0]) hash.update("|");
    for (const point of shape) {
      if (point !== previous) hash.update(`${point};`);
      previous = point;
    }
  }
  return hash.digest("hex");
}

export function parseCarRoute(body: unknown, option: RouteOption, retrievedAt?: string): CarRoute | null {
  const collection = record(body);
  if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) return null;
  const segments: RouteSegment[] = [];
  const points: RoutePoint[] = [];
  const adjacent: number[] = [];
  let summary = null;
  let cumulative = 0;
  let continuityGroup = 0;

  for (const [sequence, feature] of collection.features.entries()) {
    const row = record(feature);
    const geometry = record(row?.geometry);
    const properties = record(row?.properties) ?? {};
    if (geometry?.type === "LineString") {
      const coordinates = lineFromGeoJson(geometry.coordinates);
      if (!coordinates) return null;
      const distanceMeters = nonNegative(properties.distance);
      const previousEnd = segments.at(-1)?.coordinates.at(-1);
      if (previousEnd && coordinateGapMeters(previousEnd, coordinates[0]) > 15) continuityGroup++;
      const measured = measureVertices(coordinates, cumulative, distanceMeters);
      cumulative = measured.vertexDistancesMeters.at(-1) ?? cumulative;
      segments.push({
        sequence, continuityGroup, ...measured, coordinates, name: text(properties.name), description: text(properties.description),
        distanceMeters, timeSeconds: nonNegative(properties.time),
        roadType: nonNegative(properties.roadType), facilityType: nonNegative(properties.facilityType),
        traffic: trafficRanges(geometry.traffic, coordinates.length),
      });
    } else if (geometry?.type === "Point" && Array.isArray(geometry.coordinates)) {
      const coordinates = readCoordinates(geometry.coordinates[1], geometry.coordinates[0]);
      if (!coordinates) continue;
      if (!summary && (properties.pointType === "S" || nonNegative(properties.turnType) === 200)) {
        const distanceMeters = nonNegative(properties.totalDistance);
        const timeSeconds = nonNegative(properties.totalTime);
        if (distanceMeters !== null && timeSeconds !== null) {
          summary = { option, distanceMeters, timeSeconds, totalFare: nonNegative(properties.totalFare) };
        }
      }
      const code = nonNegative(properties.turnType);
      const pointType = text(properties.pointType);
      if (code === null && !pointType) continue;
      points.push({
        sequence, continuityGroup: null, distanceAlongRouteMeters: null, turn: classifyTurn(code),
        coordinates, code, pointType, name: text(properties.name),
        description: text(properties.description), nextRoadName: text(properties.nextRoadName),
      });
      adjacent.push(segments.length);
    }
  }

  if (!summary || !segments.length) return null;
  for (const [index, point] of points.entries()) {
    const next = adjacent[index];
    const neighbors = segments.slice(Math.max(0, next - 1), next + 1);
    if (neighbors.length === 2 && neighbors[0].continuityGroup !== neighbors[1].continuityGroup) continue;
    point.distanceAlongRouteMeters = projectRoutePosition(point.coordinates, neighbors, 35);
    if (point.distanceAlongRouteMeters !== null) point.continuityGroup = neighbors[0].continuityGroup;
  }
  return {
    id: fingerprint(segments), summaries: [summary], segments, points,
    source: { provider: "TMAP", option, coordinateSystem: "WGS84", verification: "schema_validated",
      ...(retrievedAt ? { trafficSnapshot: { retrievedAt, observedAt: null } } : {}) },
  };
}

const pending = new Map<string, Promise<RouteComparison>>();
const recent = new Map<string, { data: RouteComparison; expires: number }>();
const limit = 32;

export function findRecentRoute(id: string): CarRoute | undefined {
  let current: CarRoute | undefined;
  for (const batch of recent.values()) {
    if (batch.expires <= Date.now()) continue;
    const route = batch.data.routes.find((candidate) => candidate.id === id);
    if (route) current = route;
  }
  return current;
}

async function fetchComparison(start: Coordinates, end: Coordinates): Promise<RouteComparison> {
  const routes = new Map<string, CarRoute>();
  const issues: RouteComparison["issues"] = [];
  let blocked: string | undefined;
  let upstreamRequests = 0;

  for (const option of routeOptions) {
    if (blocked) {
      issues.push({ option, status: blocked, httpStatus: null, serviceCode: null });
      continue;
    }
    const result = await requestCarRoute({
      startX: start.lon, startY: start.lat, endX: end.lon, endY: end.lat, searchOption: option,
    });
    if ("configuration" in result) {
      blocked = "provider_unavailable";
      issues.push({ option, status: blocked, httpStatus: null, serviceCode: null });
      continue;
    }
    const { status, httpStatus, serviceCode } = result.observation;
    upstreamRequests += result.requests;
    const route = status === "ok" ? parseCarRoute(result.data, option, new Date().toISOString()) : null;
    if (route) {
      const existing = routes.get(route.id);
      if (existing) existing.summaries.push(...route.summaries);
      else routes.set(route.id, route);
      continue;
    }
    if (status === "rate_limited" || status === "authentication_error") blocked = status;
    issues.push({ option, status: status === "ok" ? "invalid_response" : status, httpStatus, serviceCode });
  }
  return { routes: [...routes.values()], issues, upstreamRequests };
}

export function compareCarRoutes(start: Coordinates, end: Coordinates): Promise<RouteComparison> {
  const key = JSON.stringify([start.lat, start.lon, end.lat, end.lon]);
  const now = Date.now();
  const cached = recent.get(key);
  if (cached && cached.expires > now) return Promise.resolve({ ...cached.data, upstreamRequests: 0 });
  const existing = pending.get(key);
  if (existing) return existing.then((data) => ({ ...data, upstreamRequests: 0 }));
  if (pending.size >= 4) {
    return Promise.resolve({ routes: [], upstreamRequests: 0, issues: routeOptions.map((option) => ({
      option, status: "rate_limited", httpStatus: null, serviceCode: null,
    })) });
  }
  const task = fetchComparison(start, end).then((data) => {
    if (recent.size >= limit) {
      const oldest = recent.keys().next().value;
      if (oldest) recent.delete(oldest);
    }
    const expires = Date.now() + (data.issues.length ? 15_000 : 90_000);
    recent.set(key, { data, expires });
    const timer = setTimeout(() => {
      if (recent.get(key)?.expires === expires) recent.delete(key);
    }, expires - Date.now());
    timer.unref();
    return data;
  }).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
