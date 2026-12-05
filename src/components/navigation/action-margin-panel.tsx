"use client";

import { useMemo } from "react";
import { analyzeDrivingEvents, calculateActionMargin, initialActionMargin, pendingEvents } from "@/lib/action-margin";
import { formatDistance, formatDuration, type CarRoute } from "@/lib/car-routes";
import { Metric } from "./ui";
import { useTrafficState } from "./route-conditions-panel";
import type { MergeAnalysis } from "@/lib/route-traffic";

const stages = { ahead: "진행 방향 확인", upcoming: "곧 준비", prepare: "준비 구간", at_event: "안내 지점" };

export function ActionMarginPanel({ route, previewMeters, merges }: {
  route: CarRoute;
  previewMeters: number | null;
  merges?: MergeAnalysis;
}) {
  const activeTraffic = useTrafficState(route) === "recent";
  const config = useMemo(() => ({ ...initialActionMargin, trafficEnabled: activeTraffic, requireVerifiedMerge: true }), [activeTraffic]);
  const events = useMemo(() => analyzeDrivingEvents(route, config, merges), [route, config, merges]);
  const progress = previewMeters;
  const next = progress === null ? undefined : events.find((event) => event.meters !== null && event.meters >= progress);
  const current = progress === null ? undefined
    : route.segments.find((segment) => (segment.vertexDistancesMeters.at(-1) ?? -1) > progress);
  const sameLocation = next ? events.filter((event) => event.meters === next.meters) : [];
  const margin = progress === null ? null : sameLocation.map((event) =>
    calculateActionMargin(event, progress, null, config, current),
  ).reduce<ReturnType<typeof calculateActionMargin>>((highest, item) =>
    item && (!highest || item.requiredMeters > highest.requiredMeters
      || (item.requiredMeters === highest.requiredMeters && item.requiredSeconds > highest.requiredSeconds)) ? item : highest, null);
  const unavailable = events.filter((event) => event.meters === null);

  return (
    <section aria-label="주행 준비 여유">
      <h3>주행 준비 여유</h3>
      <p className="muted">초기 휴리스틱으로 계산한 추정치예요. 현장 신호와 표지를 확인하세요.</p>
                  {margin && next ? (
        <>
          <p><strong>{stages[margin.stage]}</strong> · {sameLocation.map(({ kind, label, point, confirmedCongestedMerge, complexMerge }) =>
            confirmedCongestedMerge ? "최근 조회 정체 합류 준비" : complexMerge ? "복잡한 진출입·분기 준비"
              : kind === "turn" || kind === "merge_branch" ? point?.turn.label ?? label : label).join(" · ")}</p>
          <p className="muted">미리보기 위치 기준
            {margin.measured !== null && ` · GPS ${Math.round(margin.measured * 3.6)} km/h`}
            {margin.expectedSpeed !== null && ` · 구간 예상 ${Math.round(margin.expectedSpeed * 3.6)} km/h`}</p>
          <dl className="route-metrics">
            <Metric label="안내 지점까지">{formatDistance(Math.round(margin.remainingMeters))}
              {margin.remainingSeconds !== null && ` · ${formatDuration(margin.remainingSeconds)}`}</Metric>
            <Metric label="준비 거리·시간 기준">{formatDistance(Math.round(margin.requiredMeters))} · {formatDuration(margin.requiredSeconds)}</Metric>
            <Metric label="준비 여유">{formatDistance(Math.round(Math.abs(margin.distanceMarginMeters)))}
              {margin.distanceMarginMeters < 0 ? " 기준 안쪽" : " 기준까지"}
              {margin.timeMarginSeconds !== null && ` · ${formatDuration(Math.abs(margin.timeMarginSeconds))}${margin.timeMarginSeconds < 0 ? " 기준 안쪽" : " 기준까지"}`}</Metric>
          </dl>
        </>
      ) : <p className="muted">이 위치에서 거리·시간을 계산할 다음 안내 지점이 없어요.</p>}
      <details className="route-data">
        <summary>안내 근거와 미확인 항목</summary>
        <p className="muted">연속 회전 {events.filter(({ kind }) => kind === "consecutive_turns").length}건
          · 진입·진출 및 분기 {events.filter(({ kind }) => kind === "merge_branch").length}건
          · 지체·정체 진입 {events.filter(({ kind }) => kind === "congestion_entry").length}건</p>
        <ol>
          {sameLocation.map((event) => <li key={event.kind}><strong>{event.label}</strong>
            <span>{event.confirmedCongestedMerge ? "표준 노드·링크와 최근 조회 TMAP 교통 구간"
              : event.complexMerge ? "표준 노드·링크 연결 구조" : event.source}
              {" · 진행 방향 · "}{event.confidence === "provider" ? "근거 확인" : "추정"}</span>
            <span>대체 안내 {event.fallback}</span></li>)}
          {unavailable.length > 0 && <li><strong>경로상의 위치를 계산하지 못한 안내 {unavailable.length}건</strong>
            <span>경로 상세의 TMAP 안내 지점 목록에서 확인할 수 있어요.</span></li>}
          {pendingEvents.map((event) => <li key={event.kind}><strong>{event.label} · 미확인</strong>
            <span>{event.source}</span><span>대체 안내 {event.fallback}</span></li>)}
        </ol>
      </details>
    </section>
  );
}
