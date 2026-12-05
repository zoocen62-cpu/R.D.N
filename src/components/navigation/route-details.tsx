"use client";

import { useState } from "react";
import { formatDistance, formatDuration, routeOptionNames, type CarRoute, type RouteIssue, type RoutePoint } from "@/lib/car-routes";
import { formatCoordinates } from "@/lib/places";
import { difficultyLabels, type DifficultyReport } from "@/lib/driving-difficulty";
import { bestRouteSummary, recommendationLabels, type RankedRoute } from "@/lib/route-recommendation";
import { Button, Icon, Metric } from "./ui";
import { ActionMarginPanel } from "./action-margin-panel";
import type { MergeAnalysis } from "@/lib/route-traffic";
import { useTrafficState } from "./route-conditions-panel";

const roadNames: Record<number, string> = {
  0: "고속도로", 1: "자동차전용도로", 2: "국도", 3: "국가지원 지방도", 4: "지방도",
  5: "주요도로", 6: "주요도로", 7: "주요도로", 8: "기타도로", 9: "이면도로",
  10: "페리항로", 11: "아파트 단지 내 도로", 12: "시장 단지 내 도로", 16: "일반도로", 20: "번화가 링크",
};
const congestionLabels: Record<number, string> = { 0: "정보 없음", 1: "원활", 2: "서행", 3: "지체", 4: "정체" };

export function routeIssuesMessage(issue: RouteIssue) {
  if (issue.status === "no_data") return "조회 가능한 자동차 경로가 없어요.";
  if (issue.status === "rate_limited") return "호출 한도에 도달했어요. 잠시 후 다시 시도해 주세요.";
  if (issue.status === "authentication_error" || issue.status === "provider_unavailable") return "TMAP 경로 서비스의 인증 설정을 확인해야 해요.";
  if (issue.status === "timeout") return "TMAP 경로 응답 시간이 초과됐어요.";
  return issue.serviceCode ? `TMAP에서 경로를 반환하지 않았어요. 서비스 코드 ${issue.serviceCode}` : "TMAP 경로를 가져올 수 없어요.";
}

export function RouteMetrics({ route }: { route: CarRoute }) {
  const summary = bestRouteSummary(route);
  return (
    <dl className="route-metrics">
      <Metric label="소요시간">{formatDuration(summary.timeSeconds)}</Metric>
      <Metric label="거리">{formatDistance(summary.distanceMeters)}</Metric>
      <Metric label="통행료">{summary.totalFare === null ? "미제공" : `${summary.totalFare.toLocaleString("ko-KR")}원`}</Metric>
    </dl>
  );
}

function difficultyScore(score: number | null) {
  return score === null ? "산출 보류" : `${score.toFixed(1)} / 100`;
}

function RecommendationReasons({ entry }: { entry: RankedRoute }) {
  return <>
    {entry.labels.length > 0 && <p><strong>{entry.labels.map((kind) => recommendationLabels[kind]).join(" · ")}</strong></p>}
    {!entry.withinLimit && <p className="muted">설정한 추가 소요시간을 초과한 후보예요.</p>}
    {entry.extraSeconds > 0 && <p className="muted">가장 빠른 후보보다 {formatDuration(entry.extraSeconds)} 더 걸려요.</p>}
    {entry.reasons.length > 0 && <ul className="route-issues">
      {entry.reasons.map((reason) => <li key={reason}>{reason}</li>)}
    </ul>}
  </>;
}

export function RouteCard({ route, selected, onSelect, difficulty, recommendation }: {
  route: CarRoute; selected: boolean; onSelect: () => void; difficulty?: DifficultyReport; recommendation?: RankedRoute;
}) {
  const primary = bestRouteSummary(route);
  const trafficCoverage = difficulty?.components.traffic.coverage ?? 0;
  return (
    <article className={`surface route-card ${selected ? "selected-route" : ""}`}>
      <button type="button" className="route-choice" aria-pressed={selected} onClick={onSelect}>
        <span className="choice-dot" aria-hidden="true" />
        <span>{route.summaries.map(({ option }) => routeOptionNames[option]).join(" · ")}</span>
      </button>
      <RouteMetrics route={route} />
      {recommendation && <RecommendationReasons entry={recommendation} />}
      {difficulty && <dl className="route-metrics">
        <Metric label="공통 항목 난이도">{difficultyScore(difficulty.comparativeScore)}</Metric>
        <Metric label="기본 데이터 확보율">{Math.floor(difficulty.coverage * 100 + 1e-8)}%</Metric>
        <Metric label="교통정보 확인 거리">{trafficCoverage === 0 ? "미확인"
          : trafficCoverage < 0.001 ? "0.1% 미만" : `${Math.floor(trafficCoverage * 1000) / 10}%`}</Metric>
      </dl>}
      {route.summaries.length > 1 && <p className="muted route-group-note">같은 선형을 반환한 옵션을 묶었어요.</p>}
      {route.summaries.filter((summary) => summary !== primary && (summary.distanceMeters !== primary.distanceMeters
        || summary.timeSeconds !== primary.timeSeconds || summary.totalFare !== primary.totalFare)).map((summary) =>
        <p key={summary.option} className="muted route-group-note">{routeOptionNames[summary.option]} · {formatDuration(summary.timeSeconds)} · {formatDistance(summary.distanceMeters)}
          {summary.totalFare !== null && ` · ${summary.totalFare.toLocaleString("ko-KR")}원`}</p>)}
    </article>
  );
}

function pointTitle(point: RoutePoint) {
  if (point.description) return point.description;
  if (point.name) return point.name;
  return point.turn.label ?? "안내 지점";
}

export function RouteDetail({ route, onPreview, difficulty, recommendation, merges }: {
  route: CarRoute; onPreview: () => void; difficulty?: DifficultyReport; recommendation?: RankedRoute; merges?: MergeAnalysis;
}) {
  const currentTraffic = useTrafficState(route) === "recent";
  const [pointCount, setPointCount] = useState(12);
  const [segmentCount, setSegmentCount] = useState(12);
  const turns = route.points.reduce((counts, { turn }) => {
    if (turn.maneuver === "left") counts.left++;
    if (turn.maneuver === "right") counts.right++;
    if (turn.maneuver === "uturn") counts.uturn++;
    return counts;
  }, { left: 0, right: 0, uturn: 0 });

  return (
    <section className="surface detail-panel">
      <h2>{route.summaries.map(({ option }) => routeOptionNames[option]).join(" · ")}</h2>
      <RouteMetrics route={route} />
      {recommendation && <RecommendationReasons entry={recommendation} />}
      {difficulty && <details className="route-data" open>
        <summary>운전 난이도 산출 근거</summary>
        <dl className="route-metrics">
          <Metric label="공통 항목 난이도">{difficultyScore(difficulty.comparativeScore)}</Metric>
          <Metric label="확보 자료 기준 난이도">{difficultyScore(difficulty.availableScore)}</Metric>
          <Metric label="기본 데이터 확보율">{Math.floor(difficulty.coverage * 100 + 1e-8)}%</Metric>
        </dl>
        <p className="muted">초기 가중치로 계산한 예상 운전 부담이에요. 사고다발지역과 기상정보는 별도예요.</p>
        <p>연속 회전 {difficulty.counts.closeTurns}건 · 준비 여유 부족 {difficulty.counts.shortMargins}건 · 교차로 복잡도 후보 {difficulty.counts.intersections}건</p>
        <ol>
          {(Object.keys(difficultyLabels) as (keyof typeof difficultyLabels)[]).map((key) => {
            const component = difficulty.components[key];
            const grouped = new Map<string, number>();
            for (const item of component.reasons) {
              const label = key === "traffic" ? item.label : `${item.label} · ${item.source}`;
              grouped.set(label, (grouped.get(label) ?? 0) + 1);
            }
            return <li key={key}><strong>{difficultyLabels[key]}</strong>
              <span>{difficultyScore(component.score)} · 확보율 {Math.round(component.coverage * 100)}%</span>
              {component.coverage < 1 && <span>미확인 구간이 있어 공통 비교에서 제외했어요.</span>}
              {[...grouped].map(([reason, count]) => <span key={reason}>{reason}{count > 1 ? ` ${count}건` : ""}</span>)}
            </li>;
          })}
        </ol>
        {difficulty.pendingEvidence.length > 0 && <p className="muted">
          추가 자료 공통 검증 {difficulty.reviewedEvidence.length}/4종. 비보호 좌회전·정체 합류·안전표지·방향예고표지는
          후보 전체에 검증 근거가 있을 때 반영해요.
        </p>}
      </details>}
      <h3>회전 안내</h3>
      <dl className="turn-grid">
        <Metric label="좌회전">{turns.left}회</Metric>
        <Metric label="우회전">{turns.right}회</Metric>
        <Metric label="유턴">{turns.uturn}회</Metric>
      </dl>
      <p className="muted">TMAP 회전 코드 기준입니다.</p>
      <ActionMarginPanel route={route} previewMeters={0} merges={merges} />
      <details className="route-data">
        <summary>안내 지점 {route.points.length}개</summary>
        <ol>
          {route.points.slice(0, pointCount).map((point, index) => (
            <li key={index}><strong>{pointTitle(point)}</strong>
              <span>코드 {point.code ?? "미제공"} · 위도, 경도 {formatCoordinates(point.coordinates)}</span>
              {point.nextRoadName && <span>다음 도로 {point.nextRoadName}</span>}
            </li>
          ))}
        </ol>
        {pointCount < route.points.length && <Button onClick={() => setPointCount((count) => count + 24)}>안내 지점 더 보기</Button>}
      </details>
      <details className="route-data">
        <summary>도로 구간 {route.segments.length}개</summary>
        <ol>
          {route.segments.slice(0, segmentCount).map((segment, index) => (
            <li key={index}><strong>{segment.name ?? `구간 ${index + 1}`}</strong>
              <span>{segment.distanceMeters === null ? "거리 미제공" : formatDistance(segment.distanceMeters)}
                {segment.timeSeconds !== null && ` · ${formatDuration(segment.timeSeconds)}`}
                {segment.roadType !== null && ` · ${roadNames[segment.roadType] ?? "도로 유형"} (${segment.roadType})`}</span>
              <span>시설물 코드 {segment.facilityType ?? "미제공"} · 좌표 {segment.coordinates.length}개</span>
              {currentTraffic && segment.traffic.length ? segment.traffic.map((range, i) => <span key={i}>
                교통 좌표 {range.startIndex}–{range.endIndex} · {congestionLabels[range.congestion] ?? `코드 ${range.congestion}`}
                {range.verification === "documented" && ` · 제공 속도 값 ${range.speed} (단위 미확인)`}
              </span>) : <span>최근 교통 정보 없음</span>}
            </li>
          ))}
        </ol>
        {segmentCount < route.segments.length && <Button onClick={() => setSegmentCount((count) => count + 24)}>도로 구간 더 보기</Button>}
      </details>
      <Button variant="primary" className="full-width" onClick={onPreview} disabled={!route.points.length}>
        <Icon name="navigation" />경로 안내 미리보기
      </Button>
    </section>
  );
}

export function RoutePreview({ route, merges }: { route: CarRoute; merges?: MergeAnalysis }) {
  const [position, setPosition] = useState(0);
  const point = route.points[position];
  return (
    <section className="surface drive-panel">
      <div className="turn-card" aria-live="polite">
        <span className="turn-icon"><Icon name="navigation" size={32} /></span>
        <div><p>{position + 1} / {route.points.length}</p><h2>{point ? pointTitle(point) : "안내 지점 정보 없음"}</h2></div>
      </div>
      {point && <p className="drive-location">코드 {point.code ?? "미제공"} · 위도, 경도 {formatCoordinates(point.coordinates)}</p>}
      {point?.nextRoadName && <p className="muted">다음 도로 {point.nextRoadName}</p>}
      <RouteMetrics route={route} />
      <ActionMarginPanel key={route.id} route={route} previewMeters={point?.distanceAlongRouteMeters ?? null} merges={merges} />
      <div className="route-preview-controls">
        <Button disabled={position === 0} onClick={() => setPosition((current) => current - 1)}>이전 안내</Button>
        <Button variant="primary" disabled={position + 1 >= route.points.length} onClick={() => setPosition((current) => current + 1)}>다음 안내</Button>
      </div>
    </section>
  );
}
