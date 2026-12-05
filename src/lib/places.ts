export type Coordinates = { lat: number; lon: number };
export type SearchMode = "poi" | "address" | "coordinates";
export type Place = {
  id: string;
  name: string;
  address: string;
  coordinates: Coordinates;
  accuracy?: number;
};

function decimal(value: unknown) {
  if (typeof value === "number") return value;
  return typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : NaN;
}

export function readCoordinates(lat: unknown, lon: unknown): Coordinates | null {
  const point = { lat: decimal(lat), lon: decimal(lon) };
  return Number.isFinite(point.lat) && Math.abs(point.lat) <= 90
    && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180 ? point : null;
}

export function coordinatesFromText(query: string) {
  const parts = query.trim().split(/\s*,\s*|\s+/);
  return parts.length === 2 ? readCoordinates(parts[0], parts[1]) : null;
}

export function formatCoordinates({ lat, lon }: Coordinates) {
  return `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
}
