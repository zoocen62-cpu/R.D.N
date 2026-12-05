import type { CarRoute, RoutePoint, RouteSegment } from "./car-routes";
import { downstreamCongestion, type MergeAnalysis } from "./route-traffic";

export const initialActionMargin = {
  tightTurnGapMeters: 120,
  tightJunctionGapMeters: 160,
  baseSeconds: 8,
  baseMeters: 35,
  tightGapSeconds: 4,
  structureSeconds: 3,
  mergeSeconds: 5,
  congestionSeconds: 4,
  congestionFloorMeters: 35,
  mergeFloorMeters: 40,
  complexMergeSeconds: 3,
  complexMergeMeters: 20,
  trafficEnabled: true,
  requireVerifiedMerge: false,
  previewSeconds: 4,
  gpsAccuracyMeters: 30,
  gpsMaxAgeMs: 10_000,
};

export const eventDefinitions = {
  turn: { label: "회전", source: "TMAP turnType", fallback: "TMAP 기본 회전 안내" },
  consecutive_turns: { label: "연속 회전", source: "TMAP 안내점 간 누적거리", fallback: "회전을 한 지점씩 안내" },
  complex_intersection: { label: "복잡한 교차로 가능성", source: "TMAP 교차로통과 시설 및 안내점 간격", fallback: "도로명과 기본 회전 안내" },
  merge_branch: { label: "진입·진출 및 분기", source: "TMAP turnType", fallback: "TMAP 방향 및 도로명 안내" },
  congestion_entry: { label: "지체·정체 구간 진입", source: "TMAP 경로 응답의 교통 구간", fallback: "기본 경로 안내" },
  recurrent_congestion: { label: "상습 정체구간", source: "방향 및 시간대별 교통 이력 필요", fallback: "경로 조회 시 제공된 지체·정체 안내만 사용" },
  unprotected_left: { label: "비보호 좌회전", source: "진입 방향별 신호·통행 규제 자료 필요", fallback: "기본 좌회전 안내와 현장 신호·표지 확인" },
  caution_sign: { label: "안전표지 주의", source: "표지 종류·위치·적용 방향 자료 필요", fallback: "기본 경로 안내와 현장 표지 확인" },
} as const;

type Kind = keyof typeof eventDefinitions;
type PendingKind = "recurrent_congestion" | "unprotected_left" | "caution_sign";
export const pendingEvents = (["recurrent_congestion", "unprotected_left", "caution_sign"] as const).map((kind) => ({
  kind, ...eventDefinitions[kind], direction: "unconfirmed", confidence: "unconfirmed", verification: "unconfirmed",
} as const));

type Config = typeof initialActionMargin;
type DrivingEvent = {
  kind: Exclude<Kind, PendingKind>;
  meters: number | null;
  segment: RouteSegment | undefined;
  point?: RoutePoint;
  turnGap: number | null;
  junctionGap: number | null;
  structure: boolean;
  congestion: boolean;
  junctionAction: boolean;
  complexMerge?: boolean;
  confirmedCongestedMerge?: boolean;
  direction: "route_forward";
  confidence: "provider" | "heuristic";
  verification: "documented" | "derived";
} & (typeof eventDefinitions)[Exclude<Kind, PendingKind>];

function isJunctionAction(maneuver: string | null) {
  return maneuver === "entrance" || maneuver === "exit" || maneuver === "branch";
}

function nearestGap(positions: number[], meter: number) {
  let low = 0;
  let high = positions.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (positions[middle] < meter) low = middle + 1;
    else high = middle;
  }
  let next = low;
  while (positions[next] === meter) next++;
  const gap = Math.min(meter - (positions[low - 1] ?? -Infinity), (positions[next] ?? Infinity) - meter);
  return Number.isFinite(gap) ? gap : null;
}

export function analyzeDrivingEvents(route: CarRoute, config = initialActionMargin, mergeAnalysis?: MergeAnalysis) {
  const events: DrivingEvent[] = [];
  const mergePoints = new Map(mergeAnalysis?.points.map((point) => [point.sequence, point]));
  const add = (kind: DrivingEvent["kind"], data: Pick<DrivingEvent,
    "meters" | "segment" | "point" | "turnGap" | "junctionGap" | "structure" | "congestion" | "junctionAction"
    | "complexMerge" | "confirmedCongestedMerge">) => {
    const derived = kind === "consecutive_turns" || kind === "complex_intersection";
    events.push({
      kind, ...eventDefinitions[kind], ...data, direction: "route_forward",
      verification: derived ? "derived" : "documented", confidence: derived ? "heuristic" : "provider",
    });
  };
  const actions = route.points.filter((point) => point.turn.maneuver);
  const turns = actions.filter((point) => !isJunctionAction(point.turn.maneuver));
  const turnGaps = new Map<number, number>();
  for (let index = 1; index < turns.length; index++) {
    const from = turns[index - 1];
    const to = turns[index];
    if (from.distanceAlongRouteMeters === null || to.distanceAlongRouteMeters === null
      || from.continuityGroup !== to.continuityGroup) continue;
    const gap = to.distanceAlongRouteMeters - from.distanceAlongRouteMeters;
    if (gap > 0) turnGaps.set(from.sequence, gap);
  }

  const junctions = new Map<number, number[]>();
  function addJunction(group: number, meters: number) {
    const positions = junctions.get(group);
    if (positions) positions.push(meters);
    else junctions.set(group, [meters]);
  }
  for (const segment of route.segments) {
    if (segment.facilityType === 5) addJunction(segment.continuityGroup, segment.vertexDistancesMeters[0]);
  }
  for (const point of actions) {
    if (isJunctionAction(point.turn.maneuver) && point.continuityGroup !== null && point.distanceAlongRouteMeters !== null) {
      addJunction(point.continuityGroup, point.distanceAlongRouteMeters);
    }
  }
  for (const positions of junctions.values()) positions.sort((a, b) => a - b);

  let nextSegment = 0;
  for (const point of actions) {
    while (nextSegment < route.segments.length && route.segments[nextSegment].sequence < point.sequence) nextSegment++;
    const before = route.segments[nextSegment - 1];
    const after = route.segments[nextSegment];
    const meters = point.distanceAlongRouteMeters;
    const segment = before ?? after;
    const junctionAction = isJunctionAction(point.turn.maneuver);
    const structure = [before, after].some((part) => part
      && ([3, 4, 5].includes(part.facilityType ?? -1) || part.roadType === 5));
    const junctionGap = meters === null || point.continuityGroup === null ? null
      : nearestGap(junctions.get(point.continuityGroup) ?? [], meters);
    const turnGap = turnGaps.get(point.sequence) ?? null;
    const merge = mergePoints.get(point.sequence);
    const confirmedCongestedMerge = config.trafficEnabled && point.turn.maneuver === "entrance" && Boolean(merge)
      && meters !== null && point.continuityGroup !== null && downstreamCongestion(route, meters, point.continuityGroup);
    const congestion = config.trafficEnabled && meters !== null && (confirmedCongestedMerge || ((!junctionAction || !config.requireVerifiedMerge) && [before, after].some((part) => part?.traffic.some((range) =>
      range.verification === "documented" && range.congestion >= 3
      && part.vertexDistancesMeters[range.startIndex] <= meters
      && part.vertexDistancesMeters[range.endIndex] >= meters))));
    const data = { meters, segment, point, turnGap, junctionGap, structure, congestion, junctionAction,
      complexMerge: junctionAction && Boolean(merge && merge.adjacentArms >= 3), confirmedCongestedMerge };
    add(junctionAction ? "merge_branch" : "turn", data);
    if (turnGap !== null && turnGap <= config.tightTurnGapMeters) add("consecutive_turns", data);
    if ((before?.facilityType === 5 || after?.facilityType === 5)
      && ((junctionGap !== null && junctionGap <= config.tightJunctionGapMeters)
        || (turnGap !== null && turnGap <= config.tightTurnGapMeters))) add("complex_intersection", data);
  }

  let previous: { end: number; segment: RouteSegment; endIndex: number } | undefined;
  for (const segment of route.segments) {
    for (const range of segment.traffic.filter((item) => config.trafficEnabled && item.verification === "documented" && item.congestion >= 3)
      .sort((a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex)) {
      const start = segment.vertexDistancesMeters[range.startIndex];
      const end = segment.vertexDistancesMeters[range.endIndex];
      if (end <= start) continue;
      const from = segment.coordinates[range.startIndex];
      const to = previous?.segment.coordinates[previous.endIndex];
      const continuous = previous && (previous.segment === segment ? start <= previous.end
        : start === previous.end && to?.lat === from.lat && to.lon === from.lon);
      if (!continuous) {
        add("congestion_entry", { meters: start, segment, turnGap: null, junctionGap: null,
          structure: segment.facilityType === 5, congestion: true, junctionAction: false });
      }
      if (!continuous || !previous || end > previous.end) previous = { end, segment, endIndex: range.endIndex };
    }
  }
  return events.sort((a, b) => (a.meters ?? Infinity) - (b.meters ?? Infinity));
}

export function calculateActionMargin(event: DrivingEvent, progressMeters: number, gpsSpeedMps: number | null,
  config: Config = initialActionMargin, currentSegment = event.segment) {
  if (event.meters === null || !Number.isFinite(progressMeters) || progressMeters < 0) return null;
  if (currentSegment && event.segment && currentSegment.continuityGroup !== event.segment.continuityGroup) return null;
  const remainingMeters = event.meters - progressMeters;
  if (remainingMeters < 0) return null;
  const segmentSpeed = (segment: RouteSegment | undefined) =>
    segment?.distanceMeters && segment.timeSeconds ? segment.distanceMeters / segment.timeSeconds : null;
  const expectedSpeed = segmentSpeed(currentSegment);
  const measured = gpsSpeedMps !== null && Number.isFinite(gpsSpeedMps) && gpsSpeedMps >= 0 ? gpsSpeedMps : null;
  const etaSpeed = measured ?? expectedSpeed;
  const planningSpeed = Math.max(expectedSpeed ?? 0, segmentSpeed(event.segment) ?? 0, measured ?? 0);
  const congestion = config.trafficEnabled && (event.congestion || ((!event.junctionAction || !config.requireVerifiedMerge) && currentSegment?.traffic.some((range) =>
    range.verification === "documented" && range.congestion >= 3
    && currentSegment.vertexDistancesMeters[range.startIndex] <= progressMeters
    && currentSegment.vertexDistancesMeters[range.endIndex] > progressMeters)));
  const close = (event.turnGap !== null && event.turnGap <= config.tightTurnGapMeters)
    || (event.junctionGap !== null && event.junctionGap <= config.tightJunctionGapMeters);
  const requiredSeconds = config.baseSeconds + (close ? config.tightGapSeconds : 0)
    + (event.structure ? config.structureSeconds : 0) + (event.junctionAction ? config.mergeSeconds : 0)
    + (congestion ? config.congestionSeconds : 0) + (event.complexMerge ? config.complexMergeSeconds : 0);
  const floor = config.baseMeters + (congestion ? config.congestionFloorMeters : 0)
    + (event.junctionAction ? config.mergeFloorMeters : 0) + (event.complexMerge ? config.complexMergeMeters : 0);
  const requiredMeters = Math.max(floor, planningSpeed * requiredSeconds);
  const remainingSeconds = remainingMeters === 0 ? 0 : etaSpeed && etaSpeed > 0 ? remainingMeters / etaSpeed : null;
  const distanceMarginMeters = remainingMeters - requiredMeters;
  const timeMarginSeconds = remainingSeconds === null ? null : remainingSeconds - requiredSeconds;
  const stage: "at_event" | "prepare" | "upcoming" | "ahead" = remainingMeters === 0 ? "at_event"
    : distanceMarginMeters <= 0 || (timeMarginSeconds !== null && timeMarginSeconds <= 0) ? "prepare"
    : distanceMarginMeters <= planningSpeed * config.previewSeconds
      || (timeMarginSeconds !== null && timeMarginSeconds <= config.previewSeconds) ? "upcoming" : "ahead";
  return { remainingMeters, remainingSeconds, expectedSpeed, measured, requiredMeters, requiredSeconds,
    distanceMarginMeters, timeMarginSeconds, stage };
}
