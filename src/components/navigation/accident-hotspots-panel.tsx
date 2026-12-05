"use client";

import { adjacentMeters, hotspotProducts, hotspotYear, type HotspotQuery, type HotspotStatus } from "@/lib/taas/hotspots";
import { Button } from "./ui";

const states: Record<HotspotStatus, string> = {
  ok: "조회 완료", no_data: "공단 조회 결과 없음", approval_required: "상품 승인·접근 권한 확인 필요",
  failed: "조회 실패", unconfirmed: "미확인", partial: "일부 자료 확인",
};
export type HotspotView = { routeId: string; status: "loading" } | { routeId: string; status: "failed" }
  | { routeId: string; status: "ready"; result: HotspotQuery };

export function AccidentHotspotsPanel({ state, onQuery }: { state?: HotspotView; onQuery: () => void }) {
  const result = state?.status === "ready" ? state.result : undefined;
  return <section className="surface detail-panel" aria-label="경로 주변 과거 사고다발지역">
    <h2>과거 사고다발지역</h2>
    <p className="muted">한국도로교통공단의 {hotspotYear}년 기준 통계예요. 결빙은 해당 연도를 포함한 최근 5년 집계예요.
      현재 사고 상황과 운전 난이도는 별도예요.</p>
    <Button onClick={onQuery} disabled={state?.status === "loading"}>
      {state?.status === "loading" ? "사고다발지역 조회 중…" : state ? "사고다발지역 다시 조회" : "경로 주변 사고다발지역 조회"}
    </Button>
    {state?.status === "failed" && <p role="status">사고다발지역 조회에 실패했어요. 잠시 뒤 다시 시도해 주세요.</p>}
    {result && <>
      <p className="muted">경로 표본 {result.resolved}/{result.sampled}곳에서 지역 코드를 확인했고, 시군구 {result.districts.length}곳을 조회했어요.
        표본 조회에서는 경계나 짧게 지나는 시군구가 빠질 수 있어요.</p>
      {result.discoveredDistricts > result.districts.length && <p className="muted">
        조회 한도에 따라 확인된 시군구 {result.discoveredDistricts}곳 중 출발·도착 지역을 우선 조회했어요.
      </p>}
      {!result.districts.length ? <p role="status">지역 코드 미확인으로 상품별 조회를 보류했어요.</p>
        : <details className="route-data">
          <summary>지역·유형별 조회 상태</summary>
          <ul className="route-issues">
            {result.batches.map((batch) => <li key={`${batch.district}:${batch.product}`}>
              <strong>{batch.district} · <a href={`https://opendata.koroad.or.kr/api/${hotspotProducts[batch.product].reference}`}
                target="_blank" rel="noreferrer">{hotspotProducts[batch.product].label}</a></strong><span>{states[batch.status]}
                {batch.serviceCode && ` (${batch.serviceCode})`}</span>
            </li>)}
          </ul>
        </details>}
      {result.groups.length > 0 ? <>
        <p>표시된 관련 구역 {result.groups.length}곳 · 경로 교차 {result.groups.filter((group) => group.relation === "intersects").length}곳</p>
        <p className="muted">겹치는 도형은 함께 표시했어요. 인접 기준은 도형 경계까지 약 {adjacentMeters}m예요.</p>
        <ol>
          {result.groups.map((group) => <li key={group.members[0].id}>
            <strong>{group.relation === "intersects" ? "경로와 교차" : `경로 인접 · 약 ${Math.round(group.distanceMeters)}m`}</strong>
            <ul>{group.members.map((zone) => <li key={zone.id}>{hotspotProducts[zone.product].label} · {zone.name}</li>)}</ul>
          </li>)}
        </ol>
      </> : <p>{result.batches.some((batch) => batch.status === "ok" || batch.status === "no_data")
        ? "확인한 자료에서 경로와 교차하거나 인접한 도형을 찾지 못했어요." : "경로 주변 사고다발지역은 아직 미확인이에요."}</p>}
      {result.omitted > 0 && <p className="muted">표시 한도로 관련 구역 {result.omitted}곳을 생략했어요.</p>}
      <p className="muted">조회 범위와 제공 기간의 과거 기록만 참고할 수 있어요.</p>
    </>}
  </section>;
}
