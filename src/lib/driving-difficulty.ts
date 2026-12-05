import { analyzeDrivingEvents, calculateActionMargin, initialActionMargin } from "./action-margin";
import type { CarRoute } from "./car-routes";

export const difficultyWeights = {
  turn: 25, preparation: 25, intersection: 20, structure: 15, merge: 10, traffic: 5,
};
type Category = keyof typeof difficultyWeights;
const categories = Object.keys(difficultyWeights) as Category[];
export const difficultyLabels: Record<Category, string> = {
  turn: "회전 부담", preparation: "연속 회전과 준비 여유", intersection: "교차로 복잡도",
  structure: "도로 구조", merge: "합류와 분기", traffic: "교통 혼잡도",
};

export const initialDifficulty = {
  weights: difficultyWeights,
  saturation: { turn: 20, preparation: 12, intersection: 8, structure: 10, merge: 10 },
  turnUnits: { left: 2, right: 1, uturn: 3, pturn: 2.5 },
  unprotectedUnits: 3.5,
  shortGapMeters: 120,
  verifiedMergeTrafficWindowMeters: 75,
};

type EvidenceKind = "unprotected_left" | "congested_merge" | "safety_sign" | "advance_direction_sign";
const evidenceKinds: EvidenceKind[] = ["unprotected_left", "congested_merge", "safety_sign", "advance_direction_sign"];
export type VerifiedDifficultyEvidence = {
  routeId: string;
  /** Categories reviewed across the whole route, including any verified absence. */
  reviewedKinds: readonly EvidenceKind[];
  events: readonly {
    kind: EvidenceKind;
    pointSequence: number;
    source: string;
    verification: "verified" | "uncertain" | "unconfirmed";
    direction: "route_forward" | "unknown";
  }[];
};

type Reason = { label: string; source: string; points: number };
type Component = { score: number | null; coverage: number; reasons: Reason[] };
type Config = typeof initialDifficulty;
const facilityCodes = new Set([0, 1, 2, 3, 4, 5, 6, 7, 13, 90]);
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function trafficMeasure(route: CarRoute, mergeWindows: Map<number, { start: number; end: number }[]>) {
  let known = 0;
  let weighted = 0;
  for (const segment of route.segments) {
    const valid = segment.traffic.flatMap((range) => {
      const start = segment.vertexDistancesMeters[range.startIndex];
      const end = segment.vertexDistancesMeters[range.endIndex];
      return range.verification === "documented" && [1, 2, 3, 4].includes(range.congestion)
        && Number.isFinite(start) && end > start ? [{ start, end, grade: range.congestion }] : [];
    });
    if (!valid.length) continue;
    const windows = mergeWindows.get(segment.continuityGroup) ?? [];
    const relevant = windows.filter((window) => valid.some(({ start, end }) => window.start < end && window.end > start));
    const bounds = [...new Set([...valid, ...relevant].flatMap(({ start, end }) => [start, end]))].sort((a, b) => a - b);
    for (let i = 1; i < bounds.length; i++) {
      const from = bounds[i - 1];
      const to = bounds[i];
      const grade = valid.reduce((max, range) => range.start <= from && range.end >= to ? Math.max(max, range.grade) : max, 0);
      if (!grade) continue;
      known += to - from;
      if (grade < 3 || !relevant.some((window) => window.start <= from && window.end >= to)) {
        weighted += (grade - 1) / 3 * (to - from);
      }
    }
  }
  return { known, weighted };
}

export function analyzeDifficulty(route: CarRoute, config: Config = initialDifficulty, evidence?: VerifiedDifficultyEvidence,
  enabledKinds: readonly EvidenceKind[] = evidenceKinds) {
  const reasons = Object.fromEntries(categories.map((key) => [key, []])) as unknown as Record<Category, Reason[]>;
  const add = (key: Category, label: string, points: number, source = "TMAP") => reasons[key].push({ label, points, source });
  const reviews = evidence?.routeId === route.id ? enabledKinds.filter((kind) => evidence.reviewedKinds.includes(kind)) : [];
  const verified = new Map<number, NonNullable<typeof evidence>["events"][number][]>();
  for (const item of evidence?.events ?? []) {
    if (!reviews.includes(item.kind) || item.verification !== "verified" || item.direction !== "route_forward" || !item.source.trim()) continue;
    const at = verified.get(item.pointSequence) ?? [];
    at.push(item);
    verified.set(item.pointSequence, at);
  }
  const events = analyzeDrivingEvents(route, { ...initialActionMargin, tightTurnGapMeters: config.shortGapMeters });
  const complex = new Set(events.filter((event) => event.kind === "complex_intersection").map((event) => event.point?.sequence));
  const mergeWindows = new Map<number, { start: number; end: number }[]>();
  const counts = { left: 0, right: 0, uturn: 0, pturn: 0, closeTurns: 0, shortMargins: 0, intersections: 0, merges: 0, structures: 0 };
  const actions = events.filter((event) => event.kind === "turn" || event.kind === "merge_branch");
  const starts = new Map<number, number>();
  const attributedBoundaries = new Set<number>();
  for (const segment of route.segments) {
    if (!starts.has(segment.continuityGroup)) starts.set(segment.continuityGroup, segment.vertexDistancesMeters[0]);
  }
  let previousTurn: (typeof actions)[number] | undefined;
  let prepared = 0;
  let located = 0;
  for (const event of actions) {
    const point = event.point!;
    const kind = point.turn.maneuver!;
    const proof = verified.get(point.sequence) ?? [];
    const unprotected = kind === "left" ? proof.find((item) => item.kind === "unprotected_left") : undefined;
    const sign = proof.find((item) => item.kind === "safety_sign" || item.kind === "advance_direction_sign");
    if (event.meters !== null && event.segment) {
      const boundary = event.segment.vertexDistancesMeters.at(-1);
      if (boundary !== undefined && Math.abs(boundary - event.meters) <= 10) attributedBoundaries.add(boundary);
    }
    if (event.meters !== null && point.continuityGroup !== null) located++;
    if (event.kind === "merge_branch") {
      counts.merges++;
      const congestion = kind === "entrance" && event.congestion && proof.find((item) => item.kind === "congested_merge");
      if (congestion && event.meters !== null && point.continuityGroup !== null) {
        const radius = config.verifiedMergeTrafficWindowMeters;
        const windows = mergeWindows.get(point.continuityGroup) ?? [];
        windows.push({ start: event.meters - radius, end: event.meters + radius });
        mergeWindows.set(point.continuityGroup, windows);
      }
      add("merge", congestion ? "검증된 정체 합류" : point.turn.label ?? "진입·진출·분기",
        Math.max(kind === "entrance" ? 2 : 1.5, congestion ? 3.5 : sign ? 2 : 0), congestion ? congestion.source : sign?.source);
      continue;
    }
    const turn = kind as keyof typeof config.turnUnits;
    counts[turn]++;
    let shortage = 0;
    let close = false;
    if (event.meters !== null && point.continuityGroup !== null) {
      const start = starts.get(point.continuityGroup);
      const preceding = previousTurn?.point?.continuityGroup === point.continuityGroup ? previousTurn.meters : start;
      const margin = preceding == null || !event.segment ? null : calculateActionMargin({
        ...event, turnGap: null, junctionGap: null, structure: false, congestion: false,
      }, preceding, null, initialActionMargin, { ...event.segment, traffic: [] });
      close = previousTurn?.point?.continuityGroup === point.continuityGroup && preceding != null
        && event.meters > preceding && event.meters - preceding <= config.shortGapMeters;
      if (margin?.expectedSpeed != null) {
        prepared++;
        shortage = clamp(-margin.distanceMarginMeters / margin.requiredMeters);
      }
    }
    previousTurn = event;
    if (close) counts.closeTurns++;
    if (shortage > 0) counts.shortMargins++;
    if (complex.has(point.sequence)) counts.intersections++;
    const owner: Category = close || shortage > 0 ? "preparation" : complex.has(point.sequence) ? "intersection" : "turn";
    const label = owner === "preparation" ? "연속 회전·준비 여유 부족"
      : owner === "intersection" ? "교차로 통과 및 인접 행동" : point.turn.label ?? "회전";
    const source = owner === "preparation" ? "TMAP · Action Margin"
      : owner === "intersection" ? "TMAP 시설 및 안내점 간격" : "TMAP";
    const base = owner === "preparation" ? Math.max(close ? 2 : 0, 3 * shortage) : owner === "intersection" ? 2.5 : 0;
    add(owner, unprotected ? `${label} · 검증된 비보호 좌회전` : label,
      Math.max(config.turnUnits[turn], base, unprotected ? config.unprotectedUnits : sign ? 2 : 0), unprotected?.source ?? sign?.source ?? source);
  }

  let length = 0;
  let knownStructure = 0;
  for (const [index, segment] of route.segments.entries()) {
    const start = segment.vertexDistancesMeters[0];
    const meters = Math.max(0, (segment.vertexDistancesMeters.at(-1) ?? start) - start);
    length += meters;
    if (!facilityCodes.has(segment.facilityType ?? -1)) continue;
    knownStructure += meters;
    const before = route.segments[index - 1];
    if (before?.continuityGroup === segment.continuityGroup && before.facilityType !== segment.facilityType
      && facilityCodes.has(before.facilityType ?? -1) && [1, 2, 3, 4, 90].includes(segment.facilityType ?? -1)) {
      counts.structures++;
      if (!attributedBoundaries.has(start)) add("structure", "교량·터널·고가·지하도로 진입", 2);
    }
  }
  const traffic = trafficMeasure(route, mergeWindows);
  const pointCoverage = route.points.length ? route.points.filter((point) => point.turn.verification === "documented").length / route.points.length : 0;
  const lengthCoverage = (value: number) => length > 0 ? clamp(value / length) : 0;
  const locationCoverage = actions.length ? located / actions.length : 1;
  const turnCount = counts.left + counts.right + counts.uturn + counts.pturn;
  const continuous = new Set(route.segments.map((segment) => segment.continuityGroup)).size === 1;
  const coverage = {
    turn: pointCoverage,
    preparation: pointCoverage * (turnCount ? prepared / turnCount : 1) * (continuous ? 1 : 0),
    intersection: Math.min(pointCoverage * locationCoverage, lengthCoverage(knownStructure)),
    structure: lengthCoverage(knownStructure) * (continuous ? 1 : 0),
    merge: pointCoverage,
    traffic: lengthCoverage(traffic.known),
  };
  if (traffic.known > 0) add("traffic", "확인된 거리의 혼잡도", traffic.weighted / traffic.known * 100, "TMAP 교통 구간");
  const components = Object.fromEntries(categories.map((key) => {
    const items = reasons[key];
    const units = items.reduce((sum, item) => sum + item.points, 0);
    const score = key === "traffic" ? units : clamp(units / config.saturation[key]) * 100;
    return [key, { coverage: coverage[key], score: coverage[key] > 0 ? score : null, reasons: items }];
  })) as Record<Category, Component>;
  const weights = categories.reduce((sum, key) => sum + config.weights[key], 0);
  const weightedCoverage = categories.reduce((sum, key) => sum + config.weights[key] * coverage[key], 0);
  const availableScore = weightedCoverage ? categories.reduce((sum, key) =>
    sum + config.weights[key] * coverage[key] * (components[key].score ?? 0), 0) / weightedCoverage : null;
  return { components, counts, availableScore, coverage: weights ? weightedCoverage / weights : 0,
    reviewedEvidence: reviews, pendingEvidence: evidenceKinds.filter((kind) => !reviews.includes(kind)) };
}

export function compareDifficulty(routes: readonly CarRoute[], config: Config = initialDifficulty,
  evidence: readonly VerifiedDifficultyEvidence[] = []) {
  const reviewFor = (id: string) => evidence.find((item) => item.routeId === id);
  const sharedEvidence = evidenceKinds.filter((kind) => routes.length && routes.every((route) => reviewFor(route.id)?.reviewedKinds.includes(kind)));
  const reports = routes.map((route) => analyzeDifficulty(route, config, reviewFor(route.id), sharedEvidence));
  const shared = categories.filter((key) => config.weights[key] > 0
    && reports.length && reports.every((report) => report.components[key].coverage >= 1 - 1e-9));
  const weight = shared.reduce((sum, key) => sum + config.weights[key], 0);
  return new Map(routes.map((route, index) => [route.id, {
    ...reports[index], shared,
    comparativeScore: weight ? shared.reduce((sum, key) =>
      sum + config.weights[key] * (reports[index].components[key].score ?? 0), 0) / weight : null,
  }]));
}

export type DifficultyReport = ReturnType<typeof compareDifficulty> extends Map<string, infer Report> ? Report : never;
