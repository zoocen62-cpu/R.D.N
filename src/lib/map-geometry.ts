import { readCoordinates, type Coordinates } from "./places";

export type RoutePaths = Coordinates[][];
const earthRadius = 6_378_137;
const radians = Math.PI / 180;
const halfExtent = earthRadius * Math.PI;
const maxLatitude = 85.0511287798066;
export const staticMapSize = 512;

export function toWebMercator({ lat, lon }: Coordinates) {
  const clipped = Math.min(maxLatitude, Math.max(-maxLatitude, lat));
  return {
    x: earthRadius * lon * radians,
    y: earthRadius * Math.asinh(Math.tan(clipped * radians)),
  };
}

export function fromWebMercator({ x, y }: { x: number; y: number }): Coordinates | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.max(Math.abs(x), Math.abs(y)) > halfExtent + 0.000001) return null;
  const longitude = Math.max(-180, Math.min(180, x / earthRadius / radians));
  return readCoordinates(Math.atan(Math.sinh(y / earthRadius)) / radians, longitude);
}

export function lineFromGeoJson(positions: unknown): Coordinates[] | null {
  if (!Array.isArray(positions) || positions.length < 2) return null;
  const path: Coordinates[] = [];
  for (const position of positions) {
    if (!Array.isArray(position) || position.length < 2) return null;
    const point = readCoordinates(position[1], position[0]);
    if (!point) return null;
    path.push(point);
  }
  return path;
}

export function staticMapPixels(point: Coordinates, center: Coordinates, zoom: number) {
  const position = toWebMercator(point);
  const midpoint = toWebMercator(center);
  const scale = staticMapSize * 2 ** zoom / (2 * halfExtent);
  return {
    x: staticMapSize / 2 + (position.x - midpoint.x) * scale,
    y: staticMapSize / 2 - (position.y - midpoint.y) * scale,
  };
}

export function staticRouteViewport(paths: RoutePaths) {
  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  for (const path of paths) {
    for (const point of path) {
      const { x, y } = toWebMercator(point);
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
  }
  const center = fromWebMercator({ x: (left + right) / 2, y: (top + bottom) / 2 });
  if (!center) return null;
  const extent = Math.max(right - left, top - bottom, 1);
  const fit = Math.floor(Math.log2((staticMapSize - 90) * (2 * halfExtent) / (staticMapSize * extent)));
  return { center, zoom: Math.max(6, Math.min(19, fit)), clipped: fit < 6 };
}
