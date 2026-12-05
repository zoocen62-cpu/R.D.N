import type { Coordinates } from "./places";

export const routeOptions = [3, 0, 2] as const;
export type RouteOption = (typeof routeOptions)[number];
export const routeOptionNames: Record<RouteOption, string> = {
  0: "일반 추천", 2: "최소시간 우선", 3: "초보운전 옵션",
};

export type TrafficRange = {
  startIndex: number;
  endIndex: number;
  congestion: number;
  speed: number;
  verification: "documented" | "unconfirmed";
};

export type RouteSegment = {
  sequence: number;
  continuityGroup: number;
  vertexDistancesMeters: number[];
  distanceBasis: "provider_segment" | "geometry_estimate";
  coordinates: Coordinates[];
  name: string | null;
  description: string | null;
  distanceMeters: number | null;
  timeSeconds: number | null;
  roadType: number | null;
  facilityType: number | null;
  traffic: TrafficRange[];
};

export type RoutePoint = {
  sequence: number;
  continuityGroup: number | null;
  distanceAlongRouteMeters: number | null;
  turn: ReturnType<typeof import("./turn-types").classifyTurn>;
  coordinates: Coordinates;
  code: number | null;
  pointType: string | null;
  name: string | null;
  description: string | null;
  nextRoadName: string | null;
};

export type RouteSummary = {
  option: RouteOption;
  distanceMeters: number;
  timeSeconds: number;
  totalFare: number | null;
};

export type CarRoute = {
  id: string;
  source: { provider: "TMAP"; option: RouteOption; coordinateSystem: "WGS84"; verification: "schema_validated";
    trafficSnapshot?: { retrievedAt: string; observedAt: null } };
  summaries: RouteSummary[];
  segments: RouteSegment[];
  points: RoutePoint[];
};

export type RouteIssue = {
  option: RouteOption;
  status: string;
  httpStatus: number | null;
  serviceCode: string | null;
};

export type RouteComparison = {
  routes: CarRoute[];
  issues: RouteIssue[];
  upstreamRequests?: number;
  spatialReceipts?: Record<string, string>;
};

export function formatDistance(meters: number) {
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} km`;
}

export function formatDuration(seconds: number) {
  const whole = Math.round(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const remainder = whole % 60;
  return [hours && `${hours}시간`, minutes && `${minutes}분`, remainder && `${remainder}초`]
    .filter(Boolean).join(" ") || "0초";
}
