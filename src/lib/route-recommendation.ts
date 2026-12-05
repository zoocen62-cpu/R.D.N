import type { CarRoute } from "./car-routes";
import { compareDifficulty, difficultyLabels, initialDifficulty, type VerifiedDifficultyEvidence } from "./driving-difficulty";
import type { Preferences } from "./driver-preferences";

export const recommendationLabels = {
  beginner: "초보운전자 추천 경로",
  fast: "빠른 경로",
  turns: "회전 부담이 적은 경로",
  merge: "합류 및 분기 부담이 적은 경로",
};
type Kind = keyof typeof recommendationLabels;
const multiplier = { 낮음: .7, 보통: 1, 높음: 1.65 };
const roadCodes = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 20]);

export function bestRouteSummary(route: CarRoute) {
  return route.summaries.reduce((best, item) => item.timeSeconds < best.timeSeconds ? item : best);
}

function motorwayShare(route: CarRoute) {
  let known = 0;
  let motorway = 0;
  for (const section of route.segments) {
    const meters = (section.vertexDistancesMeters.at(-1) ?? 0) - (section.vertexDistancesMeters[0] ?? 0);
    if (!roadCodes.has(section.roadType ?? -1) || !(meters >= 0)) return null;
    known += meters;
    if (section.roadType === 0) motorway += meters;
  }
  return known > 0 ? motorway / known : null;
}

export function recommendRoutes(routes: readonly CarRoute[], preferences: Preferences,
  evidence: readonly VerifiedDifficultyEvidence[] = []) {
  const candidates = routes.filter((route) => route.source?.provider === "TMAP" && route.source.verification === "schema_validated" && route.summaries.length > 0
    && route.summaries.every((item) => Number.isFinite(item.timeSeconds) && item.timeSeconds > 0));
  const motorway = candidates.map(motorwayShare);
  const motorwayComparable = motorway.length > 0 && motorway.every((item) => item !== null);
  const base = initialDifficulty;
  const reports = compareDifficulty(candidates, base, evidence);
  const personalized = compareDifficulty(candidates, {
    ...base,
    turnUnits: { ...base.turnUnits, left: base.turnUnits.left * multiplier[preferences.left],
      uturn: base.turnUnits.uturn * multiplier[preferences.uturn] },
    weights: { ...base.weights, preparation: base.weights.preparation * multiplier[preferences.consecutive],
      intersection: base.weights.intersection * multiplier[preferences.intersection],
      merge: base.weights.merge * multiplier[preferences.merge] },
    unprotectedUnits: base.unprotectedUnits * multiplier[preferences.unprotected],
  }, evidence);
  const fastestSeconds = Math.min(...candidates.map((route) => bestRouteSummary(route).timeSeconds));
  const limit = Math.max(0, Number.isFinite(preferences.extraMinutes) ? preferences.extraMinutes : 0) * 60;
  const entries = candidates.map((route, index) => {
    const difficulty = reports.get(route.id)!;
    const adjusted = personalized.get(route.id)!;
    const extraSeconds = bestRouteSummary(route).timeSeconds - fastestSeconds;
    const highwayPenalty = motorwayComparable ? (motorway[index] ?? 0) * multiplier[preferences.highway] * 5 : 0;
    const personalScore = adjusted.comparativeScore !== null && adjusted.shared.some((key) => key !== "traffic")
      ? adjusted.comparativeScore + highwayPenalty : null;
    return { route, difficulty, adjusted, extraSeconds, withinLimit: extraSeconds <= limit,
      personalScore, highwayPenalty, labels: [] as Kind[], reasons: [] as string[] };
  });
  const byTime = (a: (typeof entries)[number], b: (typeof entries)[number]) =>
    a.extraSeconds - b.extraSeconds || a.route.id.localeCompare(b.route.id);
  const eligible = entries.filter((entry) => entry.withinLimit);
  const fastest = [...entries].sort(byTime)[0];
  const ordered = [...eligible].sort((a, b) => (a.personalScore ?? Infinity) - (b.personalScore ?? Infinity) || byTime(a, b));
  const pick = (kind: Kind, metric: (entry: (typeof entries)[number]) => number | null, considered = eligible) => {
    if (considered.length < 2) return;
    const scored = considered.map((entry) => ({ entry, value: metric(entry) }));
    if (scored.some(({ value }) => value === null)) return;
    scored.sort((a, b) => a.value! - b.value! || byTime(a.entry, b.entry));
    if (scored.at(-1)!.value! - scored[0].value! <= 1e-8) return;
    scored[0].entry.labels.push(kind);
    return scored[0].entry;
  };
  const recommended = pick("beginner", (entry) => entry.personalScore);
  const comparison = recommended ? ordered.find((entry) =>
    entry.personalScore !== null && entry.personalScore - recommended.personalScore! > 1e-8) : undefined;
  if (recommended && comparison) {
    const improvements = recommended.adjusted.shared.map((key) => ({
      key, difference: (comparison.adjusted.components[key].score ?? 0) - (recommended.adjusted.components[key].score ?? 0),
    })).filter(({ difference }) => difference > 1e-8).sort((a, b) => b.difference - a.difference);
    recommended.reasons.push(...improvements.slice(0, 3).map(({ key }) => `${difficultyLabels[key]}가 비교 후보보다 적어요.`));
    if (recommended.highwayPenalty < comparison.highwayPenalty) recommended.reasons.push("고속도로 구간 비중이 비교 후보보다 낮아요.");
    if (!recommended.reasons.length) recommended.reasons.push("공통 항목에서 운전자 선호도를 반영한 예상 부담이 낮아요.");
  }
  pick("fast", (entry) => entry.extraSeconds, entries)?.reasons.push("TMAP 후보 중 예상 소요시간이 가장 짧아요.");
  const turnChoice = pick("turns", ({ adjusted, difficulty }) => adjusted.shared.includes("turn")
    ? difficulty.counts.left * base.turnUnits.left * multiplier[preferences.left]
      + difficulty.counts.uturn * base.turnUnits.uturn * multiplier[preferences.uturn]
      + difficulty.counts.right * base.turnUnits.right + difficulty.counts.pturn * base.turnUnits.pturn : null);
  if (turnChoice) {
    const { left, right, uturn } = turnChoice.difficulty.counts;
    const pturn = turnChoice.difficulty.counts.pturn;
    turnChoice.reasons.push(`좌회전 ${left}회 · 우회전 ${right}회 · 유턴 ${uturn}회${pturn ? ` · P턴 ${pturn}회` : ""}. 회전 선호도를 반영한 부담이 낮아요.`);
  }
  const mergeChoice = pick("merge", ({ adjusted }) => adjusted.shared.includes("merge")
    ? adjusted.components.merge.reasons.reduce((total, item) => total + item.points, 0) : null);
  if (mergeChoice) mergeChoice.reasons.push(`진입·진출·분기 ${mergeChoice.difficulty.counts.merges}회 기준으로 부담이 낮아요.`);
  const shared = entries[0]?.difficulty.shared ?? [];
  const anyTraffic = entries.some(({ difficulty }) => difficulty.components.traffic.coverage > 0);
  return {
    entries: [...ordered, ...entries.filter((entry) => !entry.withinLimit).sort(byTime)],
    preferredId: (recommended ?? fastest)?.route.id,
    shared,
    limits: [
      ...(!shared.includes("traffic") ? [anyTraffic
        ? "일부 구간의 교통정보가 확인되지 않아 혼잡도를 비교 점수에 반영하지 않았어요. 카드에서 후보별 확인 범위를 볼 수 있어요."
        : "확인된 교통정보가 없어 혼잡도를 비교 점수에 반영하지 않았어요."] : []),
      ...(!entries[0]?.difficulty.reviewedEvidence.includes("unprotected_left")
        ? ["후보 전체의 비보호 좌회전 여부를 확인할 자료가 부족해 이번 추천에 해당 설정을 반영하지 않았어요."] : []),
      ...(!motorwayComparable ? ["도로종류 자료가 불완전해 고속도로 선호도를 이번 비교에 적용하지 않았어요."] : []),
      ...(entries.length < 2 ? ["구분할 수 있는 실제 경로가 2개 미만이라 추천 유형 비교를 보류했어요."]
        : eligible.length < 2 ? ["추가 소요시간 허용 범위 안에 비교 가능한 경로가 2개 미만이에요."] : []),
    ],
  };
}

export type RankedRoute = ReturnType<typeof recommendRoutes>["entries"][number];
