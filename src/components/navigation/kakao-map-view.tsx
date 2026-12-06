"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { RoutePaths } from "@/lib/map-geometry";
import type { Coordinates } from "@/lib/places";
import { hotspotProducts, type HotspotGroup } from "@/lib/taas/hotspots";
import type { VehicleView } from "./live-drive";
import { Button } from "./ui";
import { koreaCenter, MapZoom } from "./vector-map-view";

interface LatLng {
  getLat(): number;
  getLng(): number;
}
interface Bounds { extend(point: LatLng): void }
interface MapInstance {
  getCenter(): LatLng;
  setCenter(point: LatLng): void;
  getLevel(): number;
  setLevel(level: number): void;
  setBounds(bounds: Bounds, top: number, right: number, bottom: number, left: number): void;
  setCopyrightPosition(position: number): void;
  relayout(): void;
}
interface Overlay { setMap(map: MapInstance | null): void }
interface Marker extends Overlay { setPosition(point: LatLng): void }
interface Line extends Overlay { setOptions(options: { path: LatLng[][] }): void }
interface Maps {
  load(start: () => void): void;
  LatLng: new (lat: number, lon: number) => LatLng;
  LatLngBounds: new () => Bounds;
  CopyrightPosition: { BOTTOMRIGHT: number };
  Map: new (element: HTMLElement, options: { center: LatLng; level: number }) => MapInstance;
  CustomOverlay: new (options: { map: MapInstance; position: LatLng; content: HTMLElement; yAnchor: number; zIndex: number }) => Marker;
  Polyline: new (options: { map: MapInstance; path: LatLng[][]; strokeColor: string; strokeWeight: number; zIndex: number }) => Line;
  Polygon: new (options: { map: MapInstance; path: LatLng[][]; strokeColor: string; strokeWeight: number; fillColor: string; fillOpacity: number }) => Overlay;
  event: {
    addListener(map: MapInstance, name: string, listener: () => void): void;
    removeListener(map: MapInstance, name: string, listener: () => void): void;
  };
}

let sdk: Promise<Maps> | undefined;
function loadSdk(key: string) {
  if (sdk) return sdk;
  sdk = new Promise<Maps>((resolve, reject) => {
    const script = document.createElement("script");
    const url = new URL("https://dapi.kakao.com/v2/maps/sdk.js");
    url.searchParams.set("appkey", key);
    url.searchParams.set("autoload", "false");
    script.src = url.href;
    script.async = true;
    const fail = () => {
      window.clearTimeout(timer);
      script.remove();
      reject(new Error("Kakao Maps SDK unavailable"));
    };
    const timer = window.setTimeout(fail, 10_000);
    script.onerror = fail;
    script.onload = () => {
      const maps = (window as Window & { kakao?: { maps: Maps } }).kakao?.maps;
      if (!maps?.load) { fail(); return; }
      try {
        maps.load(() => {
          if (!maps.Map || !maps.LatLng) { fail(); return; }
          window.clearTimeout(timer);
          resolve(maps);
        });
      } catch { fail(); }
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    sdk = undefined;
    throw error;
  });
  return sdk;
}

type MarkerName = "A" | "B" | "vehicle";
type View = {
  maps: Maps;
  map: MapInstance;
  markers: Partial<Record<MarkerName, { overlay: Marker; content: HTMLElement }>>;
};

function latLng(maps: Maps, point: Coordinates) {
  return new maps.LatLng(point.lat, point.lon);
}

function updateMarker(view: View, name: MarkerName, point?: Coordinates, heading?: number | null) {
  let marker = view.markers[name];
  if (!point) {
    marker?.overlay.setMap(null);
    delete view.markers[name];
    return;
  }
  const position = latLng(view.maps, point);
  if (!marker) {
    const content = document.createElement("span");
    content.className = "kakao-map-marker";
    content.dataset.marker = name;
    content.setAttribute("aria-label", name === "vehicle" ? "GPS 차량 위치" : name === "A" ? "출발지" : "목적지");
    const overlay = new view.maps.CustomOverlay({ map: view.map, position, content, yAnchor: .5, zIndex: name === "vehicle" ? 8 : 7 });
    marker = { overlay, content };
    view.markers[name] = marker;
  } else {
    marker.overlay.setPosition(position);
  }
  marker.content.textContent = name === "vehicle" ? (heading == null ? "●" : "▲") : name;
  if (name === "vehicle") marker.content.style.transform = heading == null ? "" : "rotate(" + heading + "deg)";
}

function fit(view: View, paths: RoutePaths) {
  const bounds = new view.maps.LatLngBounds();
  for (const path of paths) for (const point of path) bounds.extend(latLng(view.maps, point));
  view.map.setBounds(bounds, 48, 55, 60, 40);
}

export function KakaoMapView({ browserKey, focused, origin, destination, paths, completed, hotspots, vehicle,
  followVehicle, driving, onMapInteraction, onUnavailable }: {
  browserKey: string;
  focused?: Coordinates;
  origin?: Coordinates;
  destination?: Coordinates;
  paths: RoutePaths;
  completed: RoutePaths;
  hotspots?: HotspotGroup[];
  vehicle?: VehicleView | null;
  followVehicle?: boolean;
  driving: boolean;
  onMapInteraction?: () => void;
  onUnavailable: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const view = useRef<View | null>(null);
  const following = useRef(false);
  const manualView = useRef(false);
  const initialFocus = useEffectEvent(() => focused);
  const shouldFollow = useEffectEvent(() => Boolean(followVehicle && vehicle));
  const onManual = useEffectEvent(() => {
    manualView.current = true;
    onMapInteraction?.();
  });

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let disposed = false;
    let release: (() => void) | undefined;
    void loadSdk(browserKey).then((maps) => {
      if (disposed) return;
      const point = initialFocus();
      const map = new maps.Map(element, { center: latLng(maps, point ?? koreaCenter), level: point ? 4 : 13 });
      map.setCopyrightPosition(maps.CopyrightPosition.BOTTOMRIGHT);
      const current: View = { maps, map, markers: {} };
      view.current = current;
      const timer = window.setTimeout(onUnavailable, 12_000);
      const onTiles = () => { window.clearTimeout(timer); setReady(true); };
      const onTouch = (event: TouchEvent) => { if (event.touches.length > 1) onManual(); };
      const onDrag = () => onManual();
      maps.event.addListener(map, "tilesloaded", onTiles);
      maps.event.addListener(map, "dragstart", onDrag);
      element.addEventListener("touchstart", onTouch, { passive: true });
      element.addEventListener("wheel", onDrag, { passive: true });
      let width = element.clientWidth;
      let height = element.clientHeight;
      const observer = new ResizeObserver(() => {
        const nextWidth = element.clientWidth, nextHeight = element.clientHeight;
        if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return;
        width = nextWidth;
        height = nextHeight;
        const center = map.getCenter();
        map.relayout();
        map.setCenter(center);
      });
      observer.observe(element);
      release = () => {
        window.clearTimeout(timer);
        observer.disconnect();
        maps.event.removeListener(map, "tilesloaded", onTiles);
        maps.event.removeListener(map, "dragstart", onDrag);
        element.removeEventListener("touchstart", onTouch);
        element.removeEventListener("wheel", onDrag);
        Object.values(current.markers).forEach(({ overlay }) => overlay.setMap(null));
        element.replaceChildren();
        view.current = null;
        manualView.current = false;
        following.current = false;
      };
    }).catch(() => { if (!disposed) onUnavailable(); });
    return () => { disposed = true; release?.(); };
  }, [browserKey, onUnavailable]);

  useEffect(() => {
    if (!ready || !view.current) return;
    updateMarker(view.current, "A", origin);
    updateMarker(view.current, "B", destination);
  }, [ready, origin, destination]);

  useEffect(() => {
    const current = view.current;
    if (!ready || !current) return;
    const path = paths.filter((line) => line.length > 1).map((line) => line.map((point) => latLng(current.maps, point)));
    const overlays = path.length ? [
      new current.maps.Polyline({ map: current.map, path, strokeColor: "#ffffff", strokeWeight: 9, zIndex: 2 }),
      new current.maps.Polyline({ map: current.map, path, strokeColor: "#00855e", strokeWeight: 6, zIndex: 3 }),
    ] : [];
    return () => overlays.forEach((overlay) => overlay.setMap(null));
  }, [ready, paths]);

  useEffect(() => {
    const current = view.current;
    if (!ready || !current || (driving && (shouldFollow() || manualView.current))) return;
    const validPaths = paths.filter((line) => line.length > 1);
    if (validPaths.length) fit(current, validPaths);
    else {
      current.map.setLevel(focused ? 4 : 13);
      current.map.setCenter(latLng(current.maps, focused ?? koreaCenter));
    }
  }, [ready, paths, focused, driving]);

  const progress = useRef<Line | null>(null);
  useEffect(() => {
    const current = view.current;
    if (!ready || !current) return;
    return () => {
      progress.current?.setMap(null);
      progress.current = null;
    };
  }, [ready]);

  useEffect(() => {
    const current = view.current;
    if (!ready || !current) return;
    const path = completed.filter((line) => line.length > 1).map((line) => line.map((point) => latLng(current.maps, point)));
    if (!path.length) {
      progress.current?.setMap(null);
      progress.current = null;
    } else if (progress.current) {
      progress.current.setOptions({ path });
    } else {
      progress.current = new current.maps.Polyline({ map: current.map, path, strokeColor: "#65758a", strokeWeight: 6, zIndex: 4 });
    }
  }, [ready, completed]);

  useEffect(() => {
    const current = view.current;
    if (!ready || !current) return;
    const overlays = (hotspots ?? []).flatMap((group) => group.members.flatMap((zone) => zone.area.map((polygon) => {
      const { color } = hotspotProducts[zone.product];
      const path = polygon.map((ring) => ring.map((point) => latLng(current.maps, point)));
      return new current.maps.Polygon({ map: current.map, path, strokeColor: color, strokeWeight: 2, fillColor: color, fillOpacity: .2 });
    })));
    return () => overlays.forEach((overlay) => overlay.setMap(null));
  }, [ready, hotspots]);

  useEffect(() => {
    const current = view.current;
    if (!ready || !current) return;
    updateMarker(current, "vehicle", vehicle?.fix, vehicle?.fix.heading);
    if (!vehicle || !followVehicle) { following.current = false; return; }
    if (!following.current && current.map.getLevel() > 4) current.map.setLevel(4);
    manualView.current = false;
    current.map.setCenter(latLng(current.maps, vehicle.fix));
    following.current = true;
  }, [ready, vehicle, followVehicle]);

  return <>
    <div ref={container} className="live-map-target kakao-map" data-kakao-ready={ready || undefined}
      data-kakao-driving={driving || undefined} />
    {!ready && <div className="map-feedback" role="status">카카오맵을 불러오는 중…</div>}
    <MapZoom disabled={!ready} onZoom={(direction) => {
      const map = view.current?.map;
      if (map) map.setLevel(map.getLevel() - direction);
    }} />
    {driving && ready && paths.some((path) => path.length > 1) && <Button className="drive-map-overview" onClick={() => {
      if (!view.current) return;
      manualView.current = true;
      onMapInteraction?.();
      fit(view.current, paths.filter((path) => path.length > 1));
    }}>전체 경로 보기</Button>}
  </>;
}
