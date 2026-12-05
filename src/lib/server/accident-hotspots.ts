import "server-only";
import { createHash } from "node:crypto";
import type { Coordinates } from "../places";
import { coordinateGapMeters } from "../route-position";
import { decodeArea, hotspotProducts, hotspotYear, locateHotspots, type Hotspot,
  type HotspotProduct, type HotspotQuery, type HotspotStatus } from "../taas/hotspots";
import { requestAccidents } from "./clients";
import { lookupDistrict } from "./tmap-places";
import { record } from "./upstream";

const products = Object.keys(hotspotProducts) as HotspotProduct[];
const pageSize = 25;
const maxPages = 2;
const districtLimit = 4;
const pending = new Map<string, Promise<HotspotQuery>>();
const pendingProducts = new Map<string, ReturnType<typeof loadDistrictProduct>>();

function integer(value: unknown) {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+$/.test(value))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

export function readHotspotPage(data: unknown, product: HotspotProduct) {
  const root = record(data);
  const body = record(record(root?.response)?.body) ?? record(root?.body) ?? root;
  const items = Array.isArray(body?.items) ? body.items : record(body?.items)?.item;
  const rows = Array.isArray(items) ? items : items && typeof items === "object" ? [items] : [];
  const zones: Hotspot[] = [];
  for (const row of rows) {
    const spot = record(row);
    const area = decodeArea(spot?.geom_json);
    if (!area || !spot) continue;
    const sourceId = [spot.afos_fid, spot.afos_id, spot.spot_cd].filter((item) =>
      typeof item === "number" || typeof item === "string").join("-");
    const hash = createHash("sha256").update(JSON.stringify(area)).digest("hex").slice(0, 20);
    zones.push({ id: `${product}:${sourceId}:${hash}`, product, area,
      name: typeof spot.spot_nm === "string" && spot.spot_nm.trim() ? spot.spot_nm.trim().slice(0, 200) : "공단 사고다발지역" });
  }
  return { total: integer(body?.totalCount), page: integer(body?.pageNo), size: integer(body?.numOfRows),
    rows: rows.length, invalid: rows.length - zones.length, zones };
}

export async function loadDistrictProduct(district: string, product: HotspotProduct, year = hotspotYear,
  request = requestAccidents) {
  const zones = new Map<string, Hotspot>();
  let status: HotspotStatus = "unconfirmed";
  let serviceCode: string | null = null;
  let invalid = false;
  let totalExpected: number | null = null;
  let pageSizeSeen: number | null = null;
  let rowsSeen = 0;
  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    const result = await request(product, { searchYearCd: year, siDo: district.slice(0, 2),
      guGun: district.slice(2), pageNo, numOfRows: pageSize });
    if ("configuration" in result) { status = zones.size ? "partial" : "unconfirmed"; break; }
    const observation = result.observation;
    serviceCode = observation.serviceCode;
    if (observation.status !== "ok") {
      status = pageNo > 1 ? "partial"
        : observation.status === "no_data" ? "no_data"
        : observation.serviceCode === "20" ? "approval_required"
        : observation.status === "invalid_response" || (observation.status === "service_error" && observation.serviceCode === "10")
          ? "unconfirmed" : "failed";
      break;
    }
    const page = readHotspotPage(result.data, product);
    if ((page.page !== null && page.page !== pageNo) || (pageNo > 1 && (page.total !== totalExpected || page.size !== pageSizeSeen))) {
      status = "partial";
      break;
    }
    totalExpected = page.total;
    pageSizeSeen = page.size;
    rowsSeen += page.rows;
    invalid ||= page.invalid > 0;
    const before = zones.size;
    for (const zone of page.zones) zones.set(zone.id, zone);
    invalid ||= zones.size - before !== page.zones.length;
    if (!page.rows || (pageNo > 1 && before === zones.size)) { status = "partial"; break; }
    if (page.total === null || page.page === null || page.size === null || page.size <= 0) {
      status = "partial";
      break;
    }
    if (rowsSeen >= page.total) { status = invalid ? "partial" : "ok"; break; }
    status = "partial";
  }
  return { district, product, status, serviceCode, zones: [...zones.values()] };
}

export function sampleDistrictPoints(paths: Coordinates[][]) {
  const spans: { a: Coordinates; b: Coordinates; start: number; length: number }[] = [];
  let total = 0;
  for (const path of paths) for (let index = 1; index < path.length; index++) {
    const a = path[index - 1], b = path[index];
    const length = coordinateGapMeters(a, b);
    if (!length) continue;
    spans.push({ a, b, start: total, length });
    total += length;
  }
  if (!spans.length) return [];
  const count = Math.max(2, Math.min(6, Math.ceil(total / 5_000) + 1));
  return Array.from({ length: count }, (_, i) => {
    const distance = total * i / (count - 1);
    const span = spans.find((candidate) => distance <= candidate.start + candidate.length) ?? spans[spans.length - 1];
    const t = Math.min(1, (distance - span.start) / span.length);
    return { lat: span.a.lat + (span.b.lat - span.a.lat) * t, lon: span.a.lon + (span.b.lon - span.a.lon) * t };
  });
}

async function query(paths: Coordinates[][]): Promise<HotspotQuery> {
  const points = sampleDistrictPoints(paths);
  const samples = await Promise.all(points.map(lookupDistrict));
  const discovered = [...new Set([samples[0], samples.at(-1), ...samples.slice(1, -1)]
    .filter((value): value is string => typeof value === "string"))];
  const districts = discovered.slice(0, districtLimit);
  const zones = new Map<string, Hotspot>();
  const batches: HotspotQuery["batches"] = [];
  const load = (district: string, product: HotspotProduct) => {
    const key = `${district}:${product}`;
    const existing = pendingProducts.get(key);
    if (existing) return existing;
    const task = loadDistrictProduct(district, product).finally(() => pendingProducts.delete(key));
    pendingProducts.set(key, task);
    return task;
  };
  for (let index = 0; index < districts.length; index += 2) {
    const results = await Promise.all(districts.slice(index, index + 2).flatMap((district) =>
      products.map((product) => load(district, product))));
    for (const { zones: items, ...status } of results) {
      batches.push(status);
      for (const zone of items) zones.set(zone.id, zone);
    }
  }
  const matches = locateHotspots(paths, [...zones.values()]);
  // Limit geometry sent to the browser, without cutting a group's polygon rings.
  let vertices = 0;
  const groups = matches.filter((group) => {
    const count = group.members.reduce((sum, zone) => sum + zone.area.flat().reduce((n, ring) => n + ring.length, 0), 0);
    if (vertices + count > 25_000) return false;
    vertices += count;
    return true;
  }).slice(0, 80);
  return { year: hotspotYear, districts, sampled: points.length, resolved: samples.filter(Boolean).length,
    discoveredDistricts: discovered.length, batches,
    groups, omitted: matches.length - groups.length };
}

export function queryRouteHotspots(paths: Coordinates[][]) {
  const key = createHash("sha256").update(JSON.stringify(paths)).digest("hex");
  const existing = pending.get(key);
  if (existing) return existing;
  if (pending.size >= 2) return null;
  const task = query(paths).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
