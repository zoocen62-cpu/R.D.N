import { analyzeDrivingEvents, calculateActionMargin, initialActionMargin } from "./action-margin";
import type { CarRoute } from "./car-routes";
import type { Coordinates } from "./places";
import { coordinateGapMeters, matchGpsPosition } from "./route-position";
import { trafficState, type MergeAnalysis, type VerifiedRoadNotice } from "./route-traffic";

export type GpsFix = Coordinates & { accuracy: number; timestamp: number; speed: number | null; heading: number | null };
type Match = Extract<ReturnType<typeof matchGpsPosition>, { status: "verified" }>;
export type DriveProgress = { fix: GpsFix; match: Match; arrivalFixes: number };

export function advanceDrive(route: CarRoute, fix: GpsFix, previous: DriveProgress | null, now: number, previousGps = previous?.fix) {
  if (!Number.isFinite(fix.timestamp) || now - fix.timestamp > initialActionMargin.gpsMaxAgeMs || fix.timestamp > now + 1000
    || (previousGps && fix.timestamp <= previousGps.timestamp)) return { status: "stale" } as const;
  if (!Number.isFinite(fix.accuracy) || fix.accuracy < 0 || fix.accuracy > initialActionMargin.gpsAccuracyMeters) {
    return { status: "weak" } as const;
  }
  const gpsElapsed = previousGps ? (fix.timestamp - previousGps.timestamp) / 1000 : Infinity;
  const gap = previousGps ? coordinateGapMeters(previousGps, fix) : 0;
  if (previousGps && gpsElapsed <= 10 && gap > 60 * gpsElapsed + fix.accuracy + previousGps.accuracy) return { status: "jump" } as const;
  const measuredSpeed = fix.speed !== null && Number.isFinite(fix.speed) && fix.speed >= 0 && fix.speed <= 60 ? fix.speed : null;
  const canInferDirection = previousGps && gpsElapsed <= 5 && gap > Math.max(8, fix.accuracy + previousGps.accuracy);
  const direction = measuredSpeed === 0 ? null : fix.heading !== null && fix.heading >= 0 && fix.heading < 360 ? fix.heading
    : canInferDirection ? (Math.atan2((fix.lon - previousGps.lon) * Math.cos(fix.lat * Math.PI / 180), fix.lat - previousGps.lat) * 180 / Math.PI + 360) % 360 : null;
  const matched = matchGpsPosition(fix, route.segments, { ...fix, heading: direction,
    speed: measuredSpeed ?? (canInferDirection ? gap / gpsElapsed : null), previous: previous?.match });
  if (matched.status !== "verified") return { status: "unmatched", fix: { ...fix, speed: measuredSpeed, heading: direction } } as const;
  const elapsed = previous ? (fix.timestamp - previous.fix.timestamp) / 1000 : Infinity;
  const match = previous && elapsed <= 10 && matched.group === previous.match.group
    && (measuredSpeed === 0 || matched.distanceMeters < previous.match.distanceMeters)
    ? { ...matched, distanceMeters: previous.match.distanceMeters } : matched;
  const last = route.segments.at(-1);
  const end = last?.coordinates.at(-1);
  const endMeters = last?.vertexDistancesMeters.at(-1);
  const nearEnd = end && endMeters !== undefined && fix.accuracy <= 18 && match.group === last?.continuityGroup
    && endMeters - match.distanceMeters <= 15 && coordinateGapMeters(fix, end) <= 20 && (measuredSpeed === null || measuredSpeed <= 5);
  const arrivalFixes = nearEnd ? 1 + (previous && elapsed <= 10 ? previous.arrivalFixes : 0) : 0;
  return { status: arrivalFixes >= 2 ? "arrived" : "tracking",
    progress: { match, fix: { ...fix, speed: measuredSpeed, heading: direction }, arrivalFixes } } as const;
}

export function remainingDrive(route: CarRoute, meters: number) {
  const end = route.segments.at(-1)?.vertexDistancesMeters.at(-1);
  if (end === undefined) return null;
  const remainingMeters = Math.max(0, end - meters);
  let seconds = 0;
  let missingTiming = false;
  for (const segment of route.segments) {
    const start = segment.vertexDistancesMeters[0];
    const stop = segment.vertexDistancesMeters.at(-1) ?? start;
    if (stop <= meters || stop <= start) continue;
    if (segment.timeSeconds === null) missingTiming = true;
    else seconds += segment.timeSeconds * (stop - Math.max(start, meters)) / (stop - start);
  }
  const fallback = route.summaries[0]?.timeSeconds;
  return { remainingMeters, seconds: missingTiming ? (fallback === undefined || end <= 0 ? null : fallback * remainingMeters / end) : seconds, missingTiming };
}

export function completedPaths(route: CarRoute, meters: number) {
  return route.segments.flatMap((segment) => {
    const distances = segment.vertexDistancesMeters;
    const cut = distances.findIndex((value) => value > meters);
    if (cut === 0) return [];
    if (cut < 0) return [segment.coordinates];
    const a = segment.coordinates[cut - 1];
    const b = segment.coordinates[cut];
    const fraction = (meters - distances[cut - 1]) / (distances[cut] - distances[cut - 1]);
    return [[...segment.coordinates.slice(0, cut), { lat: a.lat + (b.lat - a.lat) * fraction, lon: a.lon + (b.lon - a.lon) * fraction }]];
  });
}

export function nextDriveCue(route: CarRoute, progress: DriveProgress, now: number, merges?: MergeAnalysis,
  notices: readonly VerifiedRoadNotice[] = [], events?: ReturnType<typeof analyzeDrivingEvents>, trafficAllowed = true) {
  const { match, fix } = progress;
  const config = { ...initialActionMargin, requireVerifiedMerge: true, trafficEnabled: trafficAllowed && trafficState(route, now) === "recent" };
  const eligible = (events ?? analyzeDrivingEvents(route, config, merges)).filter((event) =>
    event.meters !== null && event.meters >= match.distanceMeters &&
    (event.point?.continuityGroup ?? event.segment?.continuityGroup) === match.group);
  const first = eligible[0];
  const priorityMerge = eligible.find((event) => event.confirmedCongestedMerge && event.meters !== null
    && calculateActionMargin(event, match.distanceMeters, fix.speed, config)?.stage !== "ahead"
    && (first?.meters === null || first?.meters === undefined || first.meters - match.distanceMeters > 60));
  const next = priorityMerge ?? first;
  const grouped = eligible.filter((event) => event.meters === next?.meters);
  const action = grouped.find((event) => event.kind === "merge_branch" || event.kind === "turn");
  const special = notices.find((notice) => notice.verification === "verified" && notice.direction === "route_forward"
    && Boolean(notice.linkId && notice.source) && notice.group === match.group && notice.meters >= match.distanceMeters
    && (notice.kind === "unprotected_left" ? action?.point?.turn.maneuver === "left" && notice.meters === action.meters
      : notice.meters - match.distanceMeters <= 90 && (next?.meters == null || notice.meters < next.meters - 60)));
  const strongest = grouped.map((event) => ({ event, margin: calculateActionMargin(event, match.distanceMeters, fix.speed, config) }))
    .sort((a, b) => (b.margin?.requiredMeters ?? 0) - (a.margin?.requiredMeters ?? 0))[0];
  const margin = strongest?.margin;
  const trafficMerge = grouped.some((event) => event.confirmedCongestedMerge);
  const merge = grouped.find((event) => event.kind === "merge_branch");
  const meters = special?.meters ?? next?.meters;
  if (meters == null) return null;
  const remaining = Math.max(0, meters - match.distanceMeters);
  const stage: "imminent" | "approach" | "prepare" | "ahead" = remaining <= 20 ? "imminent" : remaining <= 55 ? "approach"
    : special || (margin && (margin.stage === "prepare" || margin.stage === "upcoming")) ? "prepare" : "ahead";
  const turns = action?.point?.turn.label ?? next?.label ?? "전방 주의";
  const label = special?.kind === "unprotected_left" ? "비보호 좌회전" : special?.kind === "lane_reduction" ? "차로 감소"
    : special?.kind === "sharp_curve" ? "급커브" : special?.kind === "merge_sign" ? "합류 표지"
    : trafficMerge ? "정체 합류 준비" : merge ? `${merge.point?.turn.label ?? merge.label} 준비` : turns;
  const guidance = special?.kind === "unprotected_left" ? "신호와 반대편 차량, 보행자를 확인하세요."
    : trafficMerge ? "최근 조회에서 전방 진입 구간에 지체 또는 정체가 확인됐습니다. 진입 방향과 도로 표지판을 미리 확인하세요."
    : next?.kind === "congestion_entry" ? "경로 조회 시 전방 구간에 지체 또는 정체가 확인됐어요."
      : merge ? "진입 방향과 도로 표지판을 확인하세요." : "";
  const consecutive = grouped.find((event) => event.kind === "consecutive_turns");
  return { id: `${match.group}:${special && special.kind !== "unprotected_left" ? special.kind : "maneuver"}:${meters}`,
    stage, label, remaining, guidance, emphasis: special?.kind ?? (trafficMerge ? "traffic" : merge ? "merge" : null),
    maneuver: action?.point?.turn.maneuver ?? null,
    roadName: action?.point?.nextRoadName ?? action?.point?.name ?? next?.segment?.name ?? null,
    margin: margin ? { requiredMeters: margin.requiredMeters, distanceMarginMeters: margin.distanceMarginMeters } : null,
    consecutiveGap: consecutive?.turnGap ?? null,
    complexIntersection: grouped.some((event) => event.kind === "complex_intersection"),
    congestionEntry: next?.kind === "congestion_entry" };
}

export function claimDriveCue(history: Map<string, number>, cue: NonNullable<ReturnType<typeof nextDriveCue>>,
  now: number, lastSpoken: number) {
  const level = { ahead: 0, prepare: 1, approach: 2, imminent: 3 }[cue.stage];
  if (!level || level <= (history.get(cue.id) ?? 0) || now - lastSpoken < (level === 3 ? 4_000 : 9_000)) return false;
  history.set(cue.id, level);
  return true;
}
