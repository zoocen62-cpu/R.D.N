import { readCoordinates, type Coordinates } from "./places";

export type RoutePaths = Coordinates[][];
const earthRadius = 6_378_137;
const radians = Math.PI / 180;
const halfExtent = earthRadius * Math.PI;
const maxLatitude = 85.0511287798066;
export const staticMapSize = 512;
export type StaticMapDimensions = { width: number; height: number };
export const squareStaticMap = { width: staticMapSize, height: staticMapSize };

export function responsiveStaticMap(width: number, height: number): StaticMapDimensions {
  const scale = staticMapSize / Math.max(width, height);
  const size = (dimension: number) => Math.max(16, Math.round(dimension * scale / 16) * 16);
  return { width: size(width), height: size(height) };
}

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

export function staticMapPixels(point: Coordinates, center: Coordinates, zoom: number, dimensions = squareStaticMap) {
  const position = toWebMercator(point);
  const midpoint = toWebMercator(center);
  const scale = staticMapSize * 2 ** zoom / (2 * halfExtent);
  return {
    x: dimensions.width / 2 + (position.x - midpoint.x) * scale,
    y: dimensions.height / 2 - (position.y - midpoint.y) * scale,
  };
}

export function staticRouteViewport(paths: RoutePaths, dimensions = squareStaticMap) {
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
  const available = (side: number) => side - 2 * Math.min(45, side / 5);
  const extent = Math.max(Math.max(right - left, 1) / available(dimensions.width),
    Math.max(top - bottom, 1) / available(dimensions.height));
  const fit = Math.floor(Math.log2((2 * halfExtent) / (staticMapSize * extent)));
  return { center, zoom: Math.max(6, Math.min(19, fit)), clipped: fit < 6 };
}
