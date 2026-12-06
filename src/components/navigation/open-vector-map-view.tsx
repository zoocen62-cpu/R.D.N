"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { FeatureCollection, MultiLineString, Polygon } from "geojson";
import type { GeoJSONSource, LngLatBounds, Map as LibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { RoutePaths } from "@/lib/map-geometry";
import type { Coordinates } from "@/lib/places";
import { hotspotProducts, type HotspotGroup } from "@/lib/taas/hotspots";
import type { VehicleView } from "./live-drive";
import { Button } from "./ui";
import { defaultZoom, koreaCenter, MapZoom, placeZoom, type MapTheme } from "./vector-map-view";

const styles = {
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

function lngLat({ lon, lat }: Coordinates): [number, number] {
  return [lon, lat];
}

function lineData(paths: RoutePaths): FeatureCollection<MultiLineString> {
  const coordinates = paths.filter((path) => path.length > 1).map((path) => path.map(lngLat));
  return { type: "FeatureCollection", features: coordinates.length
    ? [{ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates } }] : [] };
}

function hotspotData(groups?: HotspotGroup[]): FeatureCollection<Polygon> {
  return { type: "FeatureCollection", features: (groups ?? []).flatMap((group) =>
    group.members.flatMap((zone) => zone.area.map((polygon) => ({
      type: "Feature" as const, properties: { color: hotspotProducts[zone.product].color },
      geometry: { type: "Polygon" as const, coordinates: polygon.map((ring) => {
        const coordinates = ring.map(lngLat);
        const first = coordinates[0];
        const last = coordinates.at(-1);
        if (first && last && (first[0] !== last[0] || first[1] !== last[1])) coordinates.push(first);
        return coordinates;
      }) },
    })))) };
}

type Props = {
  theme: MapTheme;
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
};

type Instance = {
  map: LibreMap;
  Bounds: new () => LngLatBounds;
  Marker: new (options: { element: HTMLElement; rotationAlignment?: "map" }) => Marker;
  markers: Partial<Record<"A" | "B" | "vehicle", Marker>>;
  style: string;
};

function setMarker(instance: Instance, kind: keyof Instance["markers"], point?: Coordinates, heading?: number | null) {
  let marker = instance.markers[kind];
  if (!point) {
    marker?.remove();
    delete instance.markers[kind];
    return;
  }
  if (!marker) {
    const element = document.createElement("span");
    element.className = `open-map-marker open-map-marker-${kind}`;
    element.textContent = kind;
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", kind === "vehicle" ? "GPS 차량 위치" : kind === "A" ? "출발지 마커" : "목적지 마커");
    marker = new instance.Marker({ element, ...(kind === "vehicle" ? { rotationAlignment: "map" } : {}) });
    instance.markers[kind] = marker.setLngLat(lngLat(point)).addTo(instance.map);
  } else {
    marker.setLngLat(lngLat(point));
  }
  if (kind === "vehicle") {
    const symbol = heading == null ? "■" : "▲";
    if (marker.getElement().textContent !== symbol) marker.getElement().textContent = symbol;
    marker.setRotation(heading ?? 0);
  }
}

function fitRoute(instance: Instance, paths: RoutePaths) {
  const bounds = new instance.Bounds();
  for (const path of paths) for (const point of path) bounds.extend(lngLat(point));
  if (!bounds.isEmpty()) instance.map.fitBounds(bounds, { padding: 48, maxZoom: placeZoom, bearing: 0, duration: 0 });
}

function mapStyle(theme: MapTheme) {
  return theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
    ? styles.dark : styles.light;
}

export function OpenVectorMapView({
  theme, focused, origin, destination, paths, completed, hotspots, vehicle, followVehicle, driving, onMapInteraction, onUnavailable,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<Instance>(null);
  const [ready, setReady] = useState(false);
  const following = useRef(false);
  const route = useMemo(() => lineData(paths), [paths]);
  const progress = useMemo(() => lineData(completed), [completed]);
  const accidents = useMemo(() => hotspotData(hotspots), [hotspots]);
  const initStyle = useEffectEvent(() => mapStyle(theme));
  const preserveCamera = useEffectEvent(() => Boolean(followVehicle && vehicle));
  const stopFollowing = useEffectEvent(() => onMapInteraction?.());
  const installOverlays = useEffectEvent((map: LibreMap) => {
    if (map.getSource("rdn-route")) return;
    map.addSource("rdn-accidents", { type: "geojson", data: accidents });
    map.addSource("rdn-route", { type: "geojson", data: route });
    map.addSource("rdn-progress", { type: "geojson", data: progress });
    map.addLayer({ id: "rdn-accident-fill", type: "fill", source: "rdn-accidents",
      paint: { "fill-color": ["get", "color"], "fill-opacity": .2, "fill-outline-color": ["get", "color"] } });
    const layout = { "line-cap": "round", "line-join": "round" } as const;
    map.addLayer({ id: "rdn-route-outline", type: "line", source: "rdn-route", layout,
      paint: { "line-color": "#fff", "line-width": 8 } });
    map.addLayer({ id: "rdn-route", type: "line", source: "rdn-route", layout,
      paint: { "line-color": "#00855e", "line-width": 5 } });
    map.addLayer({ id: "rdn-progress", type: "line", source: "rdn-progress", layout,
      paint: { "line-color": "#65758a", "line-width": 5 } });
  });

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let disposed = false;
    let resize: ResizeObserver | undefined;
    const timer = window.setTimeout(onUnavailable, 15_000);
    void import("maplibre-gl").then(({ Map, Marker, LngLatBounds, setWorkerUrl }) => {
      if (disposed) return;
      setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      const style = initStyle();
      const map = new Map({ container: element, style, center: lngLat(koreaCenter), zoom: defaultZoom,
        maxZoom: 19, minZoom: 5, pitchWithRotate: false, fadeDuration: 0, attributionControl: { compact: false } });
      instance.current = { map, Marker, Bounds: LngLatBounds, markers: {}, style };
      map.on("style.load", () => { if (!disposed) installOverlays(map); });
      map.once("load", () => {
        if (disposed) return;
        window.clearTimeout(timer);
        installOverlays(map);
        setReady(true);
      });
      map.on("webglcontextlost", () => { if (!disposed) onUnavailable(); });
      map.on("dragstart", () => { if (!disposed) stopFollowing(); });
      map.on("rotatestart", (event) => { if (!disposed && event.originalEvent) stopFollowing(); });
      resize = new ResizeObserver(() => { if (!disposed) map.resize(); });
      resize.observe(element);
    }).catch(() => { if (!disposed) onUnavailable(); });
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      resize?.disconnect();
      const current = instance.current;
      instance.current = null;
      following.current = false;
      if (current) {
        Object.values(current.markers).forEach((marker) => marker.remove());
        current.map.remove();
      }
    };
  }, [onUnavailable]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    const syncStyle = () => {
      const style = mapStyle(theme);
      if (current.style === style) return;
      current.style = style;
      current.map.setStyle(style);
    };
    syncStyle();
    if (theme !== "system") return;
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    preference.addEventListener("change", syncStyle);
    return () => preference.removeEventListener("change", syncStyle);
  }, [ready, theme]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    setMarker(current, "A", origin);
    setMarker(current, "B", destination);
  }, [ready, origin, destination]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    current.map.getSource<GeoJSONSource>("rdn-route")?.setData(route);
    if (preserveCamera()) return;
    if (paths.length) fitRoute(current, paths);
    else current.map.jumpTo({ center: lngLat(focused ?? koreaCenter), zoom: focused ? placeZoom : defaultZoom, bearing: 0 });
  }, [ready, route, paths, focused]);

  useEffect(() => {
    if (ready) instance.current?.map.getSource<GeoJSONSource>("rdn-progress")?.setData(progress);
  }, [ready, progress]);

  useEffect(() => {
    if (ready) instance.current?.map.getSource<GeoJSONSource>("rdn-accidents")?.setData(accidents);
  }, [ready, accidents]);

  useEffect(() => {
    const current = instance.current;
    if (!ready || !current) return;
    const heading = vehicle?.fix.heading;
    setMarker(current, "vehicle", vehicle?.fix, heading);
    if (!vehicle || !followVehicle) {
      following.current = false;
      return;
    }
    current.map.jumpTo({ center: lngLat(vehicle.fix), bearing: heading ?? 0,
      ...(following.current ? {} : { zoom: Math.max(placeZoom, current.map.getZoom()) }) });
    following.current = true;
  }, [ready, vehicle, followVehicle]);

  return <>
    <div ref={container} className="live-map-target open-vector-map" data-open-map-ready={ready || undefined}
      data-open-map-driving={driving || undefined} />
    {!ready && <div className="map-feedback" role="status">벡터 지도를 불러오는 중…</div>}
    <MapZoom disabled={!ready} onZoom={(direction) => {
      const map = instance.current?.map;
      if (map) map.zoomTo(map.getZoom() + direction, { duration: 0 });
    }} />
    {driving && ready && paths.length > 0 && <Button className="drive-map-overview" onClick={() => {
      const current = instance.current;
      if (!current) return;
      onMapInteraction?.();
      fitRoute(current, paths);
    }}>전체 경로 보기</Button>}
  </>;
}
