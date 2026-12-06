import { readCoordinates, type Coordinates } from "../places";

type LatLng = { lat(): number; lng(): number };
type Marker = { setMap(map: VectorMap | null): void; setPosition(point: LatLng): void };
type Polyline = { setMap(map: VectorMap | null): void };
type Bounds = { extend(point: LatLng): void };
type MapEvent = "ConfigLoad" | "Click" | "Zoom" | "DragStart";
type MapListener = (event: unknown) => void;
type ScreenPoint = { x: number; y: number };

export type VectorMap = {
  setCenter(point: LatLng): void;
  setBearing?(bearing: number): void;
  setMapType?(type: "ROAD" | "NIGHT"): void;
  setZoom(zoom: number): void;
  getCenter(): LatLng;
  getZoom(): number;
  zoomIn(): void;
  zoomOut(): void;
  fitBounds(bounds: Bounds, padding: number): void;
  resize(width: number, height: number): void;
  screenToReal(point: ScreenPoint): LatLng;
  on(event: MapEvent, callback: MapListener): void;
  off?(event: MapEvent, callback: MapListener): void;
  destroy?(): void;
};

export type VectorSdk = {
  LatLng: new (latitude: number, longitude: number) => LatLng;
  LatLngBounds: new (southWest: LatLng, northEast: LatLng) => Bounds;
  Point: new (x: number, y: number) => ScreenPoint;
  Map: new (elementId: string, options: { center: LatLng; width: string; height: string; zoom: number; naviControl: boolean }) => VectorMap;
  Marker: new (options: { position: LatLng; icon: string; iconSize: object; map: VectorMap }) => Marker;
  Polyline: new (options: { path: LatLng[]; strokeColor: string; strokeWeight: number; strokeOpacity: number; map: VectorMap }) => Polyline;
  Size: new (width: number, height: number) => object;
};

declare global {
  interface Window { Tmapv3?: VectorSdk }
}

const scriptId = "rdn-tmap-vector-sdk";
let pending: Promise<VectorSdk> | undefined;

function ready(sdk?: VectorSdk): sdk is VectorSdk {
  return Boolean(sdk && [sdk.Map, sdk.LatLng, sdk.LatLngBounds, sdk.Point, sdk.Marker, sdk.Polyline, sdk.Size]
    .every((constructor) => typeof constructor === "function"));
}

export function loadVectorSdk(key: string): Promise<VectorSdk> {
  if (typeof window === "undefined") return Promise.reject(new Error("TMAP Vector SDK requires a browser"));
  if (ready(window.Tmapv3)) return Promise.resolve(window.Tmapv3);
  if (pending) return pending;

  pending = new Promise<VectorSdk>((resolve, reject) => {
    const existing = document.getElementById(scriptId);
    const script = existing instanceof HTMLScriptElement ? existing : document.createElement("script");
    const cleanup = () => {
      window.clearTimeout(timer);
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };
    const onError = () => {
      cleanup();
      script.remove();
      reject(new Error("TMAP Vector SDK unavailable"));
    };
    const onLoad = () => {
      if (!ready(window.Tmapv3)) {
        onError();
        return;
      }
      cleanup();
      resolve(window.Tmapv3);
    };
    const timer = window.setTimeout(onError, 8000);
    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);
    if (!existing) {
      const src = new URL("https://apis.openapi.sk.com/tmap/vectorjs");
      src.search = new URLSearchParams({ version: "1", appKey: key }).toString();
      script.id = scriptId;
      script.src = src.toString();
      script.async = true;
      document.head.append(script);
    }
  }).catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}

export function toLatLng(sdk: VectorSdk, { lat, lon }: Coordinates) {
  return new sdk.LatLng(lat, lon);
}

export function pointFromClick(event: unknown, map: VectorMap, sdk: VectorSdk) {
  if (!event || typeof event !== "object") return null;
  type ClickData = { lngLat?: { lat?: number | (() => number); lng?: number | (() => number) }; screenPoint?: ScreenPoint };
  const detail = event as ClickData & { data?: ClickData };
  const { lngLat, screenPoint } = detail.data ?? detail;
  const coordinates = readCoordinates(typeof lngLat?.lat === "function" ? lngLat.lat() : lngLat?.lat,
    typeof lngLat?.lng === "function" ? lngLat.lng() : lngLat?.lng);
  if (coordinates) return coordinates;
  if (!screenPoint || !Number.isFinite(screenPoint.x) || !Number.isFinite(screenPoint.y)) return null;
  const point = map.screenToReal(new sdk.Point(screenPoint.x, screenPoint.y));
  return readCoordinates(point.lat(), point.lng());
}

export type { Marker, Polyline };
