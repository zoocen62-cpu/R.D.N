import { readCoordinates, type Coordinates } from "../places";

export const hotspotProducts = {
  lawViolation: { label: "법규위반", color: "#9333a9", reference: "selectVioltDataSet.do" },
  localGovernment: { label: "지자체별", color: "#98520b", reference: "selectLgDataSet.do" },
  freezing: { label: "결빙", color: "#0072a1", reference: "selectFreezingDataSet.do" },
  schoolZone: { label: "어린이보호구역", color: "#a4164e", reference: "selectSchoolChildDataSet.do" },
  pedestrian: { label: "보행자", color: "#2946ab", reference: "selectPedstriansDataSet.do" },
};
export type HotspotProduct = keyof typeof hotspotProducts;
export const hotspotYear = "2023";
export const adjacentMeters = 100;
export type Polygon = Coordinates[][];
export type Area = Polygon[];
export type Hotspot = { id: string; product: HotspotProduct; name: string; area: Area };
export type HotspotGroup = { members: Hotspot[]; relation: "intersects" | "adjacent"; distanceMeters: number };
export type HotspotStatus = "ok" | "no_data" | "approval_required" | "failed" | "unconfirmed" | "partial";
export type HotspotQuery = {
  year: string;
  districts: string[];
  sampled: number;
  resolved: number;
  discoveredDistricts: number;
  batches: { district: string; product: HotspotProduct; status: HotspotStatus; serviceCode: string | null }[];
  groups: HotspotGroup[];
  omitted: number;
};

export function decodeArea(raw: unknown): Area | null {
  let geometry = raw;
  if (typeof geometry === "string") {
    try { geometry = JSON.parse(geometry); } catch { return null; }
  }
  if (!geometry || typeof geometry !== "object") return null;
  const { type, coordinates } = geometry as { type: unknown; coordinates: unknown };
  const shapes = type === "Polygon" ? [coordinates] : type === "MultiPolygon" ? coordinates : null;
  if (!Array.isArray(shapes) || !shapes.length || shapes.length > 32) return null;
  const area: Area = [];
  let vertices = 0;
  for (const shape of shapes) {
    if (!Array.isArray(shape) || !shape.length || shape.length > 32) return null;
    const polygon: Polygon = [];
    for (const source of shape) {
      if (!Array.isArray(source) || source.length < 4 || (vertices += source.length) > 3000) return null;
      const ring: Coordinates[] = [];
      for (const pair of source) {
        const coordinate = Array.isArray(pair) && readCoordinates(pair[1], pair[0]);
        if (!coordinate || coordinate.lat < 32 || coordinate.lat > 40 || coordinate.lon < 124 || coordinate.lon > 132) return null;
        ring.push(coordinate);
      }
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first.lat !== last.lat || first.lon !== last.lon
        || ring.slice(1).reduce((sum, point, i) => sum + (ring[i].lon - first.lon) * (point.lat - first.lat)
          - (point.lon - first.lon) * (ring[i].lat - first.lat), 0) === 0) return null;
      polygon.push(ring);
    }
    area.push(polygon);
  }
  return area;
}

type XY = { x: number; y: number };
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };
function bounds(points: XY[]): Bounds {
  return points.reduce((box, { x, y }) => ({
    minX: Math.min(box.minX, x), maxX: Math.max(box.maxX, x),
    minY: Math.min(box.minY, y), maxY: Math.max(box.maxY, y),
  }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
}
function overlap(a: Bounds, b: Bounds, margin = 0) {
  return a.minX <= b.maxX + margin && a.maxX >= b.minX - margin && a.minY <= b.maxY + margin && a.maxY >= b.minY - margin;
}
function pointDistance(p: XY, a: XY, b: XY) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = dx * dx + dy * dy;
  const t = d ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function crosses(a: XY, b: XY, c: XY, d: XY) {
  const cross = (p: XY, q: XY, r: XY) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const [ab1, ab2, cd1, cd2] = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)];
  return ab1 * ab2 <= 0 && cd1 * cd2 <= 0 && overlap(bounds([a, b]), bounds([c, d]));
}
function inRing(p: XY, ring: XY[]) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y)) inside = !inside;
  }
  return inside;
}
function distanceToPolygon(a: XY, b: XY, polygon: XY[][], limit: number) {
  const inside = (p: XY) => inRing(p, polygon[0]) && !polygon.slice(1).some((ring) => inRing(p, ring));
  if (inside(a) || inside(b)) return 0;
  let distance = limit;
  for (const ring of polygon) for (let i = 1; i < ring.length; i++) {
    const c = ring[i - 1], d = ring[i];
    if (crosses(a, b, c, d)) return 0;
    if (distance > 0) distance = Math.min(distance, pointDistance(a, c, d), pointDistance(b, c, d), pointDistance(c, a, b), pointDistance(d, a, b));
  }
  return distance;
}

export function locateHotspots(paths: Coordinates[][], hotspots: Hotspot[]): HotspotGroup[] {
  // WGS84 local equirectangular metres for the proximity threshold. Polygon
  // intersection is invariant to this affine conversion.
  const origin = paths[0]?.[0];
  if (!origin) return [];
  const scale = 111_195 * Math.cos(origin.lat * Math.PI / 180);
  const project = ({ lat, lon }: Coordinates) => ({ x: (lon - origin.lon) * scale, y: (lat - origin.lat) * 111_195 });
  const spans = paths.flatMap((path) => {
    const points = path.map(project);
    return points.slice(1).map((b, i) => ({ a: points[i], b, box: bounds([points[i], b]) }));
  });
  const routeBounds = bounds(paths.flat().map(project));
  const hits = hotspots.flatMap((hotspot) => {
    const polygons = hotspot.area.map((polygon) => polygon.map((ring) => ring.map(project)));
    const box = bounds(polygons.flat(2));
    if (!overlap(routeBounds, box, adjacentMeters)) return [];
    let distance = adjacentMeters + 1;
    for (const span of spans) {
      if (!overlap(span.box, box, adjacentMeters)) continue;
      for (const polygon of polygons) distance = distanceToPolygon(span.a, span.b, polygon, distance);
      if (distance === 0) break;
    }
    return distance <= adjacentMeters ? [{ hotspot, polygons, box, distance }] : [];
  });
  const parents = hits.map((_, index) => index);
  function root(index: number): number {
    while (parents[index] !== index) index = parents[index];
    return index;
  }
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
    if (!overlap(hits[i].box, hits[j].box) || root(i) === root(j)) continue;
    const linked = hits[i].polygons.some((a) => hits[j].polygons.some((b) =>
      a.some((ring) => ring.slice(1).some((p, k) => distanceToPolygon(ring[k], p, b, 1) === 0))
      || b.some((ring) => ring.slice(1).some((p, k) => distanceToPolygon(ring[k], p, a, 1) === 0))));
    if (linked) parents[root(j)] = root(i);
  }
  const groups = new Map<number, HotspotGroup>();
  hits.forEach(({ hotspot, distance }, index) => {
    const key = root(index);
    const group = groups.get(key) ?? { members: [], relation: "adjacent", distanceMeters: Infinity };
    group.members.push(hotspot);
    group.distanceMeters = Math.min(distance, group.distanceMeters);
    if (distance === 0) group.relation = "intersects";
    groups.set(key, group);
  });
  return [...groups.values()].sort((a, b) => a.distanceMeters - b.distanceMeters);
}
