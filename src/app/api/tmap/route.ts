import { readCoordinates } from "@/lib/places";
import { staticMapSize } from "@/lib/map-geometry";
import { compareCarRoutes } from "@/lib/server/route-comparison";
import { loadStaticMap, lookupPlaces } from "@/lib/server/tmap-places";
import { record, type Observation } from "@/lib/server/upstream";
import { issueSpatialReceipt } from "@/lib/server/route-handoff";

export const runtime = "nodejs";
export const maxDuration = 20;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers });
}

function providerError({ status }: Observation) {
  return json({ error: status }, status === "rate_limited" ? 429 : status === "timeout" ? 504 : 502);
}

export function GET(request: Request) {
  const browserKey = process.env.NEXT_PUBLIC_TMAP_MAP_KEY?.trim();
  const serverKey = process.env.TMAP_API_KEY?.trim();
  const host = request.headers.get("host");
  if (!host || !/^[a-z0-9.:[\]-]+$/i.test(host)) return json({ browserKey: null });
  const protocol = request.headers.get("x-forwarded-proto") === "https" ? "https:" : new URL(request.url).protocol;
  let url: URL;
  try {
    // A locally bound Next.js server can normalize request.url to localhost.
    url = new URL(`${protocol}//${host}`);
  } catch {
    return json({ browserKey: null });
  }
  const allowed = process.env.TMAP_MAP_ALLOWED_ORIGINS?.split(",").some((value) => value.trim() === url.origin);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!browserKey || !/^[!-~]{8,512}$/.test(browserKey) || browserKey === serverKey) {
    return json({ browserKey: null, vectorStatus: "unconfigured" });
  }
  if (!allowed && !loopback) return json({ browserKey: null, vectorStatus: "origin_not_allowed" });
  return json({ browserKey, vectorStatus: "enabled" });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin && origin !== `https://${request.headers.get("host")}`
    && origin !== `http://${request.headers.get("host")}`) {
    return json({ error: "invalid_origin" }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return json({ error: "invalid_request" }, 415);
  }
  const text = await request.text().catch(() => "");
  if (!text || text.length > 1024) return json({ error: "invalid_request" }, 400);
  let input;
  try {
    input = record(JSON.parse(text));
  } catch {
    return json({ error: "invalid_request" }, 400);
  }
  if (!input) return json({ error: "invalid_request" }, 400);

  if (input.mode === "route") {
    const start = record(input.start);
    const end = record(input.end);
    const origin = readCoordinates(start?.lat, start?.lon);
    const destination = readCoordinates(end?.lat, end?.lon);
    if (!origin || !destination || (origin.lat === destination.lat && origin.lon === destination.lon)) {
      return json({ error: "invalid_request" }, 400);
    }
    const comparison = await compareCarRoutes(origin, destination);
    const statuses = comparison.issues.map((issue) => issue.status);
    const status = comparison.routes.length || statuses.every((issue) => issue === "no_data") ? 200
      : statuses.includes("rate_limited") ? 429 : statuses.includes("provider_unavailable") ? 503 : 502;
    const spatialReceipts = Object.fromEntries(comparison.routes.flatMap((route) => {
      const receipt = issueSpatialReceipt(route);
      return receipt ? [[route.id, receipt]] : [];
    }));
    return json({ ...comparison, spatialReceipts }, status);
  }

  if (input.mode === "map") {
    const point = readCoordinates(input.lat, input.lon);
    const zoom = Number(input.zoom);
    const width = input.width === undefined ? staticMapSize : input.width;
    const height = input.height === undefined ? staticMapSize : input.height;
    if (!point || !Number.isInteger(zoom) || zoom < 6 || zoom > 19 || typeof input.mark !== "boolean"
      || typeof width !== "number" || !Number.isInteger(width) || width < 1 || width > staticMapSize
      || typeof height !== "number" || !Number.isInteger(height) || height < 1 || height > staticMapSize) {
      return json({ error: "invalid_request" }, 400);
    }
    const result = await loadStaticMap(point, zoom, input.mark, width, height);
    if ("configuration" in result) return json({ error: "provider_unavailable" }, 503);
    if (result.observation.status !== "ok") return providerError(result.observation);
    if (!(result.data instanceof ArrayBuffer)) return json({ error: "invalid_response" }, 502);
    return new Response(result.data, { headers: { ...headers, "Content-Type": "image/png" } });
  }

  const mode = input.mode;
  const query = typeof input.query === "string" ? input.query.trim() : "";
  const point = readCoordinates(input.lat, input.lon);
  if (mode === "coordinates" ? !point : (mode !== "poi" && mode !== "address") || query.length < 2 || query.length > 100) {
    return json({ error: "invalid_request" }, 400);
  }
  const result = mode === "coordinates" && point ? await lookupPlaces({ mode, point })
    : await lookupPlaces({ mode: mode === "address" ? "address" : "poi", query });
  if ("configuration" in result) return json({ error: "provider_unavailable" }, 503);
  if (result.observation.status === "ok" || result.observation.status === "no_data") return json({ places: result.places });
  return providerError(result.observation);
}
