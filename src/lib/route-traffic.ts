import type { CarRoute } from "./car-routes";

export const trafficFreshForMs = 5 * 60_000;
export const routeUseLimitMs = 24 * 60 * 60_000;
export const mergeLookaheadMeters = 100;

export type MergeContext = {
  sequence: number;
  nodeId: string;
  approachLink: string;
  exitLink: string;
  adjacentArms: number;
  nearbySigns: number;
  directionSigns?: { sourceRow: string; kind: string; verification: "uncertain" }[];
  verification: "verified";
};
export type MergeAnalysis = {
  status: "ok" | "unavailable" | "expired" | "failed" | "outside_sample" | "data_unverified"
    | "connection_failed" | "query_failed" | "analysis_unavailable";
  release?: string;
  coverage?: "sample" | "nationwide";
  points: MergeContext[];
  notices?: VerifiedRoadNotice[];
};

export type VerifiedRoadNotice = {
  kind: "unprotected_left" | "merge_sign" | "lane_reduction" | "sharp_curve";
  meters: number; group: number; source: string; linkId: string; verification: "verified"; direction: "route_forward";
};

export type HistoricalTrafficSample = {
  linkId: string;
  direction: "forward" | "reverse";
  observedAt: string;
  congestion: 1 | 2 | 3 | 4;
  source: string;
};

export function trafficState(route: CarRoute, now: number) {
  const snapshot = route.source.trafficSnapshot;
  const hasTraffic = route.segments.some((segment) => segment.traffic.some((range) => range.verification === "documented"));
  if (!hasTraffic) return "no_data";
  if (!snapshot) return "unconfirmed";
  const age = now - Date.parse(snapshot.retrievedAt);
  return age >= 0 && age < trafficFreshForMs ? "recent" : "stale";
}

export function downstreamCongestion(route: CarRoute, meters: number, group: number) {
  return route.segments.some((segment) => segment.continuityGroup === group && segment.traffic.some((range) => {
    const start = segment.vertexDistancesMeters[range.startIndex];
    const end = segment.vertexDistancesMeters[range.endIndex];
    return range.verification === "documented" && range.congestion >= 3
      && end > Math.max(start, meters) && start <= meters + mergeLookaheadMeters;
  }));
}
