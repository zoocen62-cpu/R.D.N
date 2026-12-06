"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { toWebMercator } from "@/lib/map-geometry";
import { formatCoordinates, type Coordinates } from "@/lib/places";
import { loadVectorSdk, pointFromClick, toLatLng, type Marker, type Polyline, type VectorMap, type VectorSdk } from "@/lib/tmap/vector-sdk";
import { Button } from "./ui";
import { hotspotProducts, type HotspotGroup } from "@/lib/taas/hotspots";

export const koreaCenter = { lat: 36.45, lon: 127.75 };
export const defaultZoom = 7;
export const placeZoom = 15;

type MapInstance = {
  sdk: VectorSdk;
  map: VectorMap;
  markers: Partial<Record<"A" | "B" | "V", Marker>>;
  vehicleHeading?: number | null;
  lines: Polyline[];
};

const appearance = { A: "#72e6ad", B: "#b6d7fd", V: "#ffe1a1" };
export type MapTheme = "system" | "light" | "dark";

function fitRoute(instance: MapInstance, paths: readonly (readonly Coordinates[])[]) {
  const first = paths.find((path) => path.length > 1)?.[0];
  if (!first) return;
  const { map, sdk } = instance;
  const start = toLatLng(sdk, first);
  const bounds = new sdk.LatLngBounds(start, start);
  for (const path of paths) {
    if (path.length < 2) continue;
    for (const point of path) bounds.extend(toLatLng(sdk, point));
  }
  map.fitBounds(bounds, 55);
}

function markerIcon(label: keyof typeof appearance, heading?: number | null) {
  if (label === "V") {
    const symbol = heading == null ? '<rect x="12" y="11" width="10" height="12" rx="3" fill="white"/>' :
      `<path d="M17 6l8 19-8-5-8 5z" fill="white" transform="rotate(${heading} 17 17)"/>`;
    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34"><circle cx="17" cy="17" r="15" fill="#123459" stroke="white" stroke-width="2"/>${symbol}</svg>`)}`;
  }
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="42" viewBox="0 0 34 42"><path d="M17 41C12 33 1 24 1 17a16 16 0 1 1 32 0c0 7-11 16-16 24z" fill="${appearance[label]}" stroke="#fff" stroke-width="2"/><text x="17" y="22" text-anchor="middle" fill="#122435" font-size="15" font-weight="700" font-family="sans-serif">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(icon)}`;
}

function updateMarker(instance: MapInstance, label: keyof typeof appearance, point?: Coordinates | null, heading?: number | null) {
  let previous = instance.markers[label];
  if (!point) {
    previous?.setMap(null);
    delete instance.markers[label];
    return;
  }
  if (label === "V" && heading !== instance.vehicleHeading) {
    previous?.setMap(null);
    previous = undefined;
    instance.vehicleHeading = heading;
  }
  const position = toLatLng(instance.sdk, point);
  if (previous) {
    previous.setPosition(position);
    return;
  }
  instance.markers[label] = new instance.sdk.Marker({
    position, icon: markerIcon(label, heading), iconSize: new instance.sdk.Size(34, label === "V" ? 34 : 42), map: instance.map,
  });
}

export function MapZoom({ onZoom, disabled }: { onZoom: (direction: number) => void; disabled?: boolean }) {
  return <div className="map-zoom">
    <Button aria-label="지도 확대" disabled={disabled} onClick={() => onZoom(1)}>+</Button>
    <Button aria-label="지도 축소" disabled={disabled} onClick={() => onZoom(-1)}>−</Button>
  </div>;
}

type Props = {
  browserKey: string;
  theme: MapTheme;
  focused: Coordinates | null;
  origin: Coordinates | null;
  destination: Coordinates | null;
  routePaths: readonly (readonly Coordinates[])[];
  vehiclePosition?: Coordinates | null;
  vehicleHeading?: number | null;
  followVehicle?: boolean;
  completedPaths: readonly (readonly Coordinates[])[];
  onMapInteraction?: () => void;
  hotspots?: HotspotGroup[];
  driving?: boolean;
  onUnavailable: () => void;
};

export function VectorMapView({
  browserKey, focused, origin, destination, routePaths, vehiclePosition, vehicleHeading, followVehicle, completedPaths, onMapInteraction, hotspots,
  onUnavailable, driving, theme,
}: Props) {
  const elementId = `tmap-${useId().replaceAll(/[^a-z0-9_-]/gi, "")}`;
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<MapInstance>(null);
  const pointerStart = useRef<{ x: number; y: number; id: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [clicked, setClicked] = useState<Coordinates | null>(null);
  const [viewZoom, setViewZoom] = useState(defaultZoom);
  const followingVehicle = useEffectEvent(() => Boolean(followVehicle && vehiclePosition));
  const stopFollowing = useEffectEvent(() => onMapInteraction?.());

  useEffect(() => {
    let mounted = true;
    let resize: ResizeObserver | undefined;
    let configTimer: number | undefined;
    let removeListeners: (() => void) | undefined;
    const element = container.current;
    if (!element) return;
    loadVectorSdk(browserKey).then((sdk) => {
      if (!mounted) return;
      const map = new sdk.Map(elementId, {
        center: toLatLng(sdk, koreaCenter), width: "100%", height: `${element.clientHeight}px`, zoom: defaultZoom, naviControl: false,
      });
      instance.current = { sdk, map, markers: {}, lines: [] };
      const click = (event: unknown) => {
        const point = pointFromClick(event, map, sdk);
        if (mounted && point) setClicked(point);
      };
      const updateZoom = () => { if (mounted) setViewZoom(Math.round(map.getZoom())); };
      const onDragStart = () => { if (mounted) stopFollowing(); };
      const onConfigLoad = () => {
        if (!mounted || resize) return;
        window.clearTimeout(configTimer);
        map.on("Click", click);
        map.on("Zoom", updateZoom);
        map.on("DragStart", onDragStart);
        resize = new ResizeObserver(([entry]) => {
          if (mounted && entry) {
            const { width, height } = entry.contentRect;
            if (width > 0 && height > 0) map.resize(Math.round(width), Math.round(height));
          }
        });
        resize.observe(element);
        setReady(true);
      };
      removeListeners = () => {
        map.off?.("ConfigLoad", onConfigLoad);
        if (!resize) return;
        map.off?.("Click", click);
        map.off?.("Zoom", updateZoom);
        map.off?.("DragStart", onDragStart);
      };
      configTimer = window.setTimeout(onUnavailable, 10_000);
      map.on("ConfigLoad", onConfigLoad);
    }).catch(() => { if (mounted) onUnavailable(); });
    return () => {
      mounted = false;
      window.clearTimeout(configTimer);
      resize?.disconnect();
      removeListeners?.();
      const current = instance.current;
      instance.current = null;
      if (current) {
        Object.values(current.markers).forEach((marker) => marker.setMap(null));
        current.lines.forEach((line) => line.setMap(null));
        current.map.destroy?.();
      }
      element.replaceChildren();
    };
  }, [browserKey, elementId, onUnavailable]);

  useEffect(() => {
    const map = instance.current?.map;
    if (!ready || !map?.setMapType) return;
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      const type = theme === "dark" || (theme === "system" && preference.matches) ? "NIGHT" : "ROAD";
      try { map.setMapType?.(type); } catch { /* Keep the current base map if the SDK declines the style. */ }
    };
    sync();
    if (theme !== "system") return;
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, [ready, theme]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    updateMarker(current, "A", origin);
    updateMarker(current, "B", destination);
  }, [ready, origin, destination]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    const heading = followVehicle && current.map.setBearing && vehicleHeading != null ? 0 : vehicleHeading;
    updateMarker(current, "V", vehiclePosition, heading == null ? null : Math.round(heading / 5) * 5);
  }, [ready, vehiclePosition, vehicleHeading, followVehicle]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    current.map.setCenter(toLatLng(current.sdk, focused ?? koreaCenter));
    current.map.setZoom(focused ? placeZoom : defaultZoom);
  }, [ready, focused]);

  useEffect(() => {
    const current = instance.current;
    if (ready && current && followVehicle && vehiclePosition) {
      current.map.setCenter(toLatLng(current.sdk, vehiclePosition));
      if (current.map.getZoom() < placeZoom) current.map.setZoom(placeZoom);
    }
    if (ready && current) current.map.setBearing?.(followVehicle && vehiclePosition ? vehicleHeading ?? 0 : 0);
  }, [ready, followVehicle, vehiclePosition, vehicleHeading]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    const { sdk, map } = current;
    current.lines.forEach((line) => line.setMap(null));
    const paths = routePaths.filter((path) => path.length > 1).map((path) => path.map((point) => toLatLng(sdk, point)));
    current.lines = paths.map((path) => new sdk.Polyline({
      path, strokeColor: "#008a63", strokeWeight: 6, strokeOpacity: 0.9, map,
    }));
    if (paths.length && !followingVehicle()) fitRoute(current, routePaths);
  }, [ready, routePaths]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    const { sdk, map } = current;
    const lines = completedPaths.filter((path) => path.length > 1).map((path) => new sdk.Polyline({
      path: path.map((point) => toLatLng(sdk, point)), strokeColor: "#65758a", strokeWeight: 6, strokeOpacity: 1, map,
    }));
    return () => lines.forEach((line) => line.setMap(null));
  }, [ready, completedPaths]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current || !hotspots?.length) return;
    const { sdk, map } = current;
    const outlines = hotspots.flatMap((group) => group.members.flatMap((zone) => zone.area.flatMap((polygon) =>
      polygon.map((ring) => new sdk.Polyline({ path: ring.map((point) => toLatLng(sdk, point)),
        strokeColor: hotspotProducts[zone.product].color, strokeWeight: 3, strokeOpacity: .85, map })))));
    return () => outlines.forEach((line) => line.setMap(null));
  }, [ready, hotspots]);

  const projected = clicked ? toWebMercator(clicked) : null;
  return (
    <>
      <div ref={container} id={elementId} className="live-map-target"
        onPointerDownCapture={(event) => {
          if (!event.isPrimary) { onMapInteraction?.(); return; }
          pointerStart.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        }}
        onPointerMoveCapture={(event) => {
          const start = pointerStart.current;
          if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) {
            pointerStart.current = null;
            onMapInteraction?.();
          }
        }}
        onPointerUpCapture={() => { pointerStart.current = null; }}
        onPointerCancelCapture={() => { pointerStart.current = null; }}
        onWheelCapture={onMapInteraction} onKeyDownCapture={(event) => {
          if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "+", "-"].includes(event.key)) onMapInteraction?.();
        }} />
      {!ready && <div className="map-feedback" role="status">TMAP 지도를 불러오는 중…</div>}
      <MapZoom disabled={!ready} onZoom={(direction) => {
        onMapInteraction?.();
        if (direction > 0) instance.current?.map.zoomIn();
        else instance.current?.map.zoomOut();
      }} />
      {driving && ready && routePaths.some((path) => path.length > 1) &&
        <Button className="drive-map-overview" onClick={() => {
          const current = instance.current;
          if (!current) return;
          onMapInteraction?.();
          current.map.setBearing?.(0);
          fitRoute(current, routePaths);
        }}>전체 경로 보기</Button>}
      {ready && !driving && <div className="map-label vector-map-readout" aria-live="polite">
        <span>확대 단계 {viewZoom}</span>
        {clicked && projected && <>
          <span>클릭한 좌표 · WGS84 {formatCoordinates(clicked)}</span>
          <span>EPSG:3857 · X {projected.x.toFixed(0)}m · Y {projected.y.toFixed(0)}m</span>
        </>}
      </div>}
    </>
  );
}
