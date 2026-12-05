"use client";

import { useEffect, useState } from "react";
import { formatDistance, formatDuration, type CarRoute } from "@/lib/car-routes";
import { trafficFreshForMs, trafficState, type MergeAnalysis } from "@/lib/route-traffic";
import type { RouteWeather } from "@/lib/route-weather";
import { Button } from "./ui";
import { needsNetworkRefresh, useNetworkHealth } from "@/lib/browser-network";

export type ConditionView = { routeId: string; status: "loading" | "failed" }
  | { routeId: string; status: "ready"; weather: RouteWeather; merges: MergeAnalysis; requestedAt: number };

const koreaTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
});
const trafficNames = ["정보 없음", "원활", "서행", "지체", "정체"];
const weatherStates = { failed: "예보 조회 실패", unconfirmed: "예보 미확인", no_data: "해당 시간대 자료 없음", ok: "조회 완료" };

export function useTrafficState(route: CarRoute) {
  const [now, setNow] = useState(0);
  const network = useNetworkHealth();
  const received = route.source.trafficSnapshot?.retrievedAt;
  useEffect(() => {
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const expiry = received && window.setTimeout(() => setNow(Date.now()),
      Math.max(0, Date.parse(received) + trafficFreshForMs - Date.now() + 5));
    return () => { window.clearTimeout(first); if (expiry) window.clearTimeout(expiry); };
  }, [received]);
  const freshness = trafficState(route, now);
  return freshness === "recent" && (network === "offline" || network === "unstable" || network === "recovered"
    || needsNetworkRefresh(received)) ? "stale" : freshness;
}

export function RouteConditionsPanel({ route, state, freezing, onQuery }: {
  route: CarRoute; state?: ConditionView; freezing: boolean; onQuery: () => void;
}) {
  const freshness = useTrafficState(route);
  const result = state?.status === "ready" ? state : undefined;
  const [limit, setLimit] = useState(8);
  const [cooling, setCooling] = useState(false);
  const requestedAt = result?.requestedAt;
  useEffect(() => {
    if (!requestedAt) return;
    const start = window.setTimeout(() => setCooling(Date.now() - requestedAt < 60_000), 0);
    const end = window.setTimeout(() => setCooling(false), Math.max(0, requestedAt + 60_000 - Date.now()));
    return () => { window.clearTimeout(start); window.clearTimeout(end); };
  }, [requestedAt]);
  const traffic = route.segments.flatMap((part) => part.traffic.filter((range) => range.verification === "documented").map((range) => ({
    part, range, start: part.vertexDistancesMeters[range.startIndex], end: part.vertexDistancesMeters[range.endIndex],
  })));
  return <section className="surface detail-panel" aria-label="경로 기상과 교통">
    <h2>경로 기상과 교통</h2>
    <h3>기상청 단기예보</h3>
    <Button onClick={onQuery} disabled={state?.status === "loading" || (Boolean(result) && cooling)}>
      {state?.status === "loading" ? "경로 정보 조회 중…" : result && cooling ? "갱신은 1분 후 가능" : "경로 예보와 합류 자료 조회"}
    </Button>
    {state?.status === "failed" && <p className="data-status" data-state="failed" role="status">경로 정보를 조회하지 못했어요.</p>}
    {result && <>
      <p className="muted">조회 요청 {koreaTime.format(new Date(result.weather.retrievedAt))} KST.
        출발은 조회 시점, 나머지는 예상 통과 시점에 가까운 격자 예보예요.</p>
      <ul className="route-issues">{result.weather.points.map(({ label, grid, forecast, status }) =>
        <li key={label}><strong>{label}</strong>
          {forecast ? <span>
            기온 {forecast.temperature === null ? "미제공" : `${forecast.temperature}°C`} · 강수확률 {forecast.probability === null ? "미제공" : `${forecast.probability}%`}<br />
            강수형태 {forecast.precipitationType ?? "미제공"} · 1시간 강수량 {forecast.precipitationAmount ?? "미제공"}<br />
            발표 {koreaTime.format(new Date(forecast.issuedAt))} · 예보 {koreaTime.format(new Date(forecast.validAt))} KST
          </span> : <span>{weatherStates[status]}</span>}
          <span>5km 격자 {grid.nx}, {grid.ny}</span>
        </li>)}</ul>
      <p className="muted">{freezing
        ? "같은 경로에 과거 결빙 사고다발지역이 조회됐어요. 위 예보는 도로 표면의 결빙 관측 자료와 구분해 참고하세요."
        : "기온·강수 예보와 과거 결빙 사고다발지역은 함께 참고할 수 있어요. 도로 표면의 결빙 상태는 미확인이에요."}</p>
    </>}
    <h3>TMAP 경로 교통</h3>
    {route.source.trafficSnapshot && <p className="muted">
      경로 교통 조회 {koreaTime.format(new Date(route.source.trafficSnapshot.retrievedAt))} KST · 공급자 관측 기준시각 미제공
    </p>}
    <p>{freshness === "recent" ? "최근 조회한 경로 응답을 사용해요."
      : freshness === "stale" ? "교통정보를 조회한 지 5분이 지나 도로 구조를 기준으로 준비를 안내해요."
        : "사용 가능한 최신 교통정보가 없어 도로 구조를 기준으로 준비를 안내해요."}</p>
    {freshness === "recent" && <details className="route-data">
      <summary>교통정보가 있는 구간 {traffic.length}개</summary>
      <ol>{traffic.slice(0, limit).map(({ part, range, start, end }, index) => (
        <li key={index}><strong>{part.name ?? "경로 구간"} · {trafficNames[range.congestion]}</strong>
          <span>{formatDistance(Math.round(start))}–{formatDistance(Math.round(end))} · 제공 속도 값 {range.speed} (단위 미확인)</span>
          <span>해당 도로 구간 전체의 예상 소요시간 {part.timeSeconds === null ? "미제공" : formatDuration(part.timeSeconds)}</span>
        </li>))}</ol>
      {limit < traffic.length && <Button onClick={() => setLimit((value) => value + 24)}>교통 구간 더 보기</Button>}
    </details>}
    {result && <p className="data-status" data-state={result.merges.status} role="status">{result.merges.status === "ok" && result.merges.coverage === "sample"
      ? "PostGIS 표본 조회를 완료했어요. 표본 결과는 검증 참고용이에요."
      : result.merges.status === "ok"
      ? `표준 도로망의 방향·연결을 확인한 합류·분기 ${result.merges.points.length}곳 · 자료 ${result.merges.release}`
      : result.merges.status === "expired" ? "공간 분석을 하려면 경로를 다시 조회해 주세요."
      : result.merges.status === "outside_sample" ? "이 경로는 PostGIS 검증 표본 범위 밖이에요."
      : result.merges.status === "data_unverified" ? (result.merges.coverage === "nationwide"
        ? "이 경로의 방향과 도로 연결 근거를 충분히 확인하지 못했어요."
        : "표본에서 후보를 찾았어요. 방향과 도로 연결 근거는 미확인 상태예요.")
      : result.merges.status === "connection_failed" ? "공간 분석 데이터베이스에 연결하지 못했어요."
      : result.merges.status === "query_failed" ? "공간 분석 질의를 완료하지 못했어요."
      : result.merges.status === "analysis_unavailable" ? "이 경로의 공간 분석을 완료할 수 없어 TMAP 안내를 참고해요."
        : "공간 분석을 확인할 수 없어 TMAP 도로 구조와 진출입 안내를 참고해요."}</p>}
    {result?.merges.points.length ? <details className="route-data">
      <summary>확인된 도로 연결과 주변 표지</summary>
      <ul className="route-issues">{result.merges.points.map((point) => <li key={point.sequence}>
        <strong>노드 {point.nodeId} · 연결 방향 {point.adjacentArms}개</strong>
        <span>진입 링크 {point.approachLink} → 진출 링크 {point.exitLink}</span>
        <span>100m 내 표지 자료 {point.nearbySigns}건 · 표지의 적용 방향 미확인</span>
      </li>)}</ul>
    </details> : null}
  </section>;
}
