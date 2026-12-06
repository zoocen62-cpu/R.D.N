"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { responsiveStaticMap, squareStaticMap, staticMapPixels, staticRouteViewport, type RoutePaths, type StaticMapDimensions } from "@/lib/map-geometry";
import type { CarRoute } from "@/lib/car-routes";
import { formatCoordinates, type Place } from "@/lib/places";
import { hotspotProducts, type HotspotGroup, type HotspotProduct } from "@/lib/taas/hotspots";
import { type FieldId, tmapRequest } from "./place-search";
import { Button, Icon } from "./ui";
import { defaultZoom, koreaCenter, MapZoom, placeZoom, VectorMapView, type MapTheme } from "./vector-map-view";
import type { VehicleView } from "./live-drive";
import { completedPaths } from "@/lib/live-navigation";
import { OpenVectorMapView } from "./open-vector-map-view";
import { KakaoMapView } from "./kakao-map-view";

type MapProps = {
  theme: MapTheme;
  origin: Place | null;
  destination: Place | null;
  focused: FieldId;
  onFocus: (field: FieldId) => void;
  route?: CarRoute | null;
  vehicle?: VehicleView | null;
  followVehicle?: boolean;
  onMapInteraction?: () => void;
  onResumeFollow?: () => void;
  hotspots?: HotspotGroup[];
};

const emptyRoute: RoutePaths = [];
const kakaoBrowserKey = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim();

function StaticMapView({ place, paths, hotspots, vehicle, completed, onMapInteraction }: {
  place: Place | null; paths: RoutePaths; hotspots?: HotspotGroup[]; vehicle?: VehicleView | null;
  completed: RoutePaths; onMapInteraction?: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<StaticMapDimensions>();
  const size = dimensions ?? squareStaticMap;
  const viewport = useMemo(() => staticRouteViewport(paths, size), [paths, size]);
  const center = viewport?.center ?? place?.coordinates ?? koreaCenter;
  const showMarker = Boolean(place && !viewport);
  const baseZoom = viewport?.zoom ?? (place ? placeZoom : defaultZoom);
  const [zoomOffset, setZoomOffset] = useState(0);
  const zoom = Math.max(6, Math.min(19, baseZoom + zoomOffset));
  const [retry, setRetry] = useState(0);
  const [image, setImage] = useState<{ key: string; url: string }>();
  const [failedKey, setFailedKey] = useState<string>();
  const key = `${size.width}:${size.height}:${zoom}:${retry}`;

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width <= 0 || height <= 0) return;
      const next = responsiveStaticMap(width, height);
      setDimensions((current) => current?.width === next.width && current.height === next.height ? current : next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!dimensions) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await tmapRequest({ mode: "map", ...center, zoom, mark: showMarker, ...dimensions }, controller.signal);
        if (!response.ok) throw new Error("Map unavailable");
        const blob = await response.blob();
        if (!controller.signal.aborted) {
          setImage({ key, url: URL.createObjectURL(blob) });
          setFailedKey(undefined);
        }
      } catch {
        if (!controller.signal.aborted) setFailedKey(key);
      }
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, center, showMarker, zoom, dimensions]);

  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);

  const current = image?.key === key ? image : null;
  const failed = failedKey === key;
  const lines = useMemo(() => paths.map((path) => path.map((point) => {
    const { x, y } = staticMapPixels(point, center, zoom, size);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ")), [paths, center, zoom, size]);
  const start = paths[0]?.[0];
  const end = paths.at(-1)?.at(-1);
  const vehiclePoint = vehicle && staticMapPixels(vehicle.fix, center, zoom, size);
  return (
    <>
      <div className="static-map-frame" ref={frame}>
      {current && !failed && <Image unoptimized src={current.url} alt={viewport ? "선택 경로 주변의 TMAP 지도" : place ? `${place.name} 주변의 TMAP 지도` : "대한민국 TMAP 지도"}
        width={size.width} height={size.height} className="static-map-image" />}
      {current && !failed && lines.length > 0 && <svg className="static-route-layer" role="img"
        aria-label={hotspots?.length ? "자동차 경로선과 과거 사고다발지역" : "TMAP이 반환한 실제 자동차 경로선"}
        viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none">
        {hotspots?.flatMap((group) => group.members).map((zone) => zone.area.map((polygon, index) => {
          const d = polygon.map((ring) => ring.map((point, vertex) => {
            const { x, y } = staticMapPixels(point, center, zoom, size);
            return `${vertex ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
          }).join(" ") + " Z").join(" ");
          const { color } = hotspotProducts[zone.product];
          return <path key={`${zone.id}:${index}`} d={d} fill={color} fillOpacity=".2" fillRule="evenodd" stroke={color} strokeWidth="2" />;
        }))}
        {lines.map((line, index) => <polyline key={index} points={line} fill="none" stroke="#fff" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />)}
        {lines.map((line, index) => <polyline key={index} points={line} fill="none" stroke="#00855e" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />)}
        {completed.map((path, index) => <polyline key={index} points={path.map((point) => {
          const { x, y } = staticMapPixels(point, center, zoom, size);
          return `${x},${y}`;
        }).join(" ")} fill="none" stroke="#65758a" strokeWidth="5" />)}
        {[start, end].map((point, index) => {
          if (!point) return null;
          const { x, y } = staticMapPixels(point, center, zoom, size);
          return <g key={index} transform={`translate(${x} ${y})`}>
            <circle r="10" fill={index ? "#163853" : "#006445"} stroke="#fff" strokeWidth="2" />
            <text textAnchor="middle" y="4" fill="#fff" fontSize="11" fontWeight="700">{index ? "B" : "A"}</text>
          </g>;
        })}
        {vehiclePoint && <g transform={`translate(${vehiclePoint.x} ${vehiclePoint.y}) rotate(${vehicle?.fix.heading ?? 0})`} aria-label="GPS 차량 위치">
          <circle r="12" fill="#123459" stroke="white" strokeWidth="2" />
          <path d={vehicle?.fix.heading != null ? "M0 -9 L7 7 L0 4 L-7 7 Z" : "M-5 -5 H5 V5 H-5 Z"} fill="white" />
        </g>}
      </svg>}
      </div>
      {viewport?.clipped && <div className="map-label static-extent">정적 지도 범위를 벗어난 구간이 있어요.</div>}
      {(!current || failed) && <div className="map-feedback" role="status">{failed ? "TMAP 지도를 불러올 수 없어요." : "TMAP 지도를 불러오는 중…"}
        {failed && <Button className="map-retry" onClick={() => setRetry((value) => value + 1)}>지도 다시 불러오기</Button>}</div>}
      <MapZoom onZoom={(direction) => {
        onMapInteraction?.();
        setZoomOffset(Math.max(6, Math.min(19, zoom + direction)) - baseZoom);
      }} />
      {onMapInteraction && !viewport?.clipped && <p className="map-label static-extent">정적 지도 · 화면 자동 추적 미지원</p>}
    </>
  );
}

export function TmapMap({ theme, origin, destination, focused, onFocus, route, vehicle, followVehicle, onMapInteraction, onResumeFollow, hotspots }: MapProps) {
  const [state, setState] = useState<{ key: string | null } | null>(null);
  const [kakaoUnavailable, setKakaoUnavailable] = useState(false);
  const [openMapUnavailable, setOpenMapUnavailable] = useState(false);
  const [retry, setRetry] = useState(0);
  const driving = Boolean(onResumeFollow);
  const speed = vehicle?.fix.speed;
  const [hiddenProducts, setHiddenProducts] = useState<HotspotProduct[]>([]);
  const markSdkUnavailable = useCallback(() => setState({ key: null }), []);
  const markKakaoUnavailable = useCallback(() => setKakaoUnavailable(true), []);
  const markOpenMapUnavailable = useCallback(() => setOpenMapUnavailable(true), []);
  const mapMode = kakaoBrowserKey && !kakaoUnavailable ? "kakao"
    : !state ? "loading" : state.key ? "vector" : openMapUnavailable ? "static" : "open-vector";
  const mapLabel = mapMode === "static" ? "TMAP 정적 지도" : mapMode === "open-vector" ? "OpenFreeMap 벡터 지도"
    : mapMode === "kakao" ? "카카오맵" : mapMode === "vector" ? "TMAP 지도" : "지도";
  const place = (focused === "origin" ? origin ?? destination : destination ?? origin);
  const paths = useMemo(() => route ? route.segments.map((segment) => segment.coordinates) : emptyRoute, [route]);
  const meters = vehicle?.meters;
  const completed = useMemo(() => route && meters != null ? completedPaths(route, meters) : emptyRoute, [route, meters]);
  const staticKey = route?.id ?? place?.id ?? "korea";
  const shownProducts = useMemo(() => [...new Set(hotspots?.flatMap((group) => group.members.map((zone) => zone.product)) ?? [])], [hotspots]);
  const visibleHotspots = useMemo(() => hotspots?.map((group) => ({
    ...group, members: group.members.filter((zone) => !hiddenProducts.includes(zone.product)),
  })).filter((group) => group.members.length), [hotspots, hiddenProducts]);

  useEffect(() => {
    if (kakaoBrowserKey && !kakaoUnavailable) return;
    const controller = new AbortController();
    fetch("/api/tmap", { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Map configuration unavailable");
      const config = await response.json();
      if (!controller.signal.aborted) setState({ key: typeof config.browserKey === "string" ? config.browserKey : null });
    }).catch(() => { if (!controller.signal.aborted) setState({ key: null }); });
    return () => controller.abort();
  }, [retry, kakaoUnavailable]);

  return (
    <>
      <section className="map-panel live-map" aria-label={mapLabel} data-map-mode={mapMode}>
        {mapMode === "kakao" && kakaoBrowserKey
          ? <KakaoMapView browserKey={kakaoBrowserKey} focused={place?.coordinates} origin={origin?.coordinates}
            destination={destination?.coordinates} paths={paths} completed={completed} hotspots={visibleHotspots}
            vehicle={vehicle} followVehicle={followVehicle} driving={driving} onMapInteraction={onMapInteraction}
            onUnavailable={markKakaoUnavailable} />
          : !state ? <div className="map-feedback" role="status">지도 설정을 확인하는 중…</div>
          : state.key
            ? <VectorMapView browserKey={state.key} theme={theme} focused={place?.coordinates ?? null}
              origin={origin?.coordinates ?? null} destination={destination?.coordinates ?? null}
              routePaths={paths} vehiclePosition={vehicle?.fix} vehicleHeading={vehicle?.fix.heading} followVehicle={followVehicle}
              completedPaths={completed} onMapInteraction={onMapInteraction} hotspots={visibleHotspots} driving={driving}
              onUnavailable={markSdkUnavailable} />
            : !openMapUnavailable ? <OpenVectorMapView focused={place?.coordinates} origin={origin?.coordinates}
              destination={destination?.coordinates} paths={paths} completed={completed} hotspots={visibleHotspots}
              vehicle={vehicle} followVehicle={followVehicle} driving={driving} onMapInteraction={onMapInteraction}
              onUnavailable={markOpenMapUnavailable} />
            : <StaticMapView key={staticKey} place={place} paths={paths} completed={completed} vehicle={vehicle}
              onMapInteraction={onMapInteraction} hotspots={visibleHotspots} />}
        <div className="live-map-title map-label"><Icon name="map" size={17} />{mapLabel}</div>
        {driving && <span className="map-label drive-speed" aria-label="GPS 현재 속도">
          {speed == null ? "—" : Math.round(speed * 3.6)} km/h
        </span>}
        {driving && (mapMode === "vector" || mapMode === "open-vector" || mapMode === "kakao") && <Button className="drive-map-follow" aria-pressed={followVehicle}
          onClick={followVehicle ? onMapInteraction : onResumeFollow}>
          {followVehicle ? "자동 추적 끄기" : "차량 위치 따라가기"}
        </Button>}
      </section>
      {mapMode === "static" && <details className="route-data drive-map-status">
        <summary>지도 연결 상태</summary>
        <p>동적 지도를 불러오지 못해 TMAP 정적 지도를 표시하고 있어요.</p>
        <Button onClick={() => {
          setState(null);
          setKakaoUnavailable(false);
          setOpenMapUnavailable(false);
          setRetry((value) => value + 1);
        }}>동적 지도 다시 확인</Button>
      </details>}
      {!!shownProducts.length && <fieldset className="map-point-tools">
        <legend>과거 사고다발지역 표시 유형</legend>
        {shownProducts.map((product) => <label key={product}>
          <input type="checkbox" checked={!hiddenProducts.includes(product)} onChange={() =>
            setHiddenProducts((hidden) => hidden.includes(product) ? hidden.filter((item) => item !== product) : [...hidden, product])} />
          <span style={{ color: hotspotProducts[product].color }}> ■ {hotspotProducts[product].label} </span>
        </label>)}
      </fieldset>}
      {!driving && <div className="map-point-tools">
        {origin && <Button onClick={() => { onMapInteraction?.(); onFocus("origin"); }} aria-pressed={focused === "origin"}>A · 출발지</Button>}
        {destination && <Button onClick={() => { onMapInteraction?.(); onFocus("destination"); }} aria-pressed={focused === "destination"}>B · 목적지</Button>}
        {place && <p className="map-caption">선택 지점 · {place.name} · 위도, 경도 {formatCoordinates(place.coordinates)}</p>}
        {mapMode === "static" && !route && <p className="map-caption">정적 지도에서는 선택한 지점의 마커를 볼 수 있어요.</p>}
      </div>}
    </>
  );
}
