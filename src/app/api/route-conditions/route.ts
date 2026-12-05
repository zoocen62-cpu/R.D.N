import { readCoordinates } from "@/lib/places";
import type { WeatherPoint } from "@/lib/route-weather";
import { spatialRouteContext } from "@/lib/server/spatial-provider";
import { findRecentRoute } from "@/lib/server/route-comparison";
import { routeForecast } from "@/lib/server/route-forecast";
import { record } from "@/lib/server/upstream";
import { maxSpatialRequestBytes, verifySpatialReceipt } from "@/lib/server/route-handoff";

export const runtime = "nodejs";
export const maxDuration = 35;

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

async function readRequest(request: Request) {
  if (Number(request.headers.get("content-length")) > maxSpatialRequestBytes) return;
  const reader = request.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return parts.join("") + decoder.decode();
      size += value.byteLength;
      if (size > maxSpatialRequestBytes) {
        await reader.cancel();
        return;
      }
      parts.push(decoder.decode(value, { stream: true }));
    }
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(request.url).origin
    && origin !== `http://${request.headers.get("host")}` && origin !== `https://${request.headers.get("host")}`)) {
    return json({ error: "cross_origin" }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return json({ error: "invalid_request" }, 415);
  const raw = await readRequest(request).catch(() => undefined);
  if (!raw) return json({ error: "invalid_request" }, 400);
  let payload;
  try { payload = record(JSON.parse(raw)); } catch { return json({ error: "invalid_request" }, 400); }
  if (typeof payload?.routeId !== "string" || !/^[a-f0-9]{64}$/.test(payload.routeId)) {
    return json({ error: "invalid_request" }, 400);
  }
  let spatialRoute;
  if (payload.route !== undefined || payload.receipt !== undefined) {
    const signedRoute = record(payload.route);
    if (!signedRoute || typeof payload.receipt !== "string") return json({ error: "invalid_route_receipt" }, 400);
    const handoff = verifySpatialReceipt(payload.routeId, signedRoute, payload.receipt);
    if (handoff.status === "invalid") return json({ error: "invalid_route_receipt" }, 400);
    if (handoff.status === "verified") spatialRoute = handoff.route;
  } else if (!process.env.VERCEL) {
    spatialRoute = findRecentRoute(payload.routeId);
  }
  if (payload.roadOnly === true) return json({ merges: await spatialRouteContext(spatialRoute) });
  const input = payload?.points;
  if (!Array.isArray(input) || input.length < 2 || input.length > 4) return json({ error: "invalid_request" }, 400);
  const points: WeatherPoint[] = [];
  for (const [index, item] of input.entries()) {
    const row = record(item);
    const coordinate = record(row?.coordinates);
    const coordinates = readCoordinates(coordinate?.lat, coordinate?.lon);
    const offsetSeconds = row?.offsetSeconds;
    if (!coordinates || coordinates.lat < 32 || coordinates.lat > 40 || coordinates.lon < 124 || coordinates.lon > 132
      || typeof offsetSeconds !== "number" || !Number.isFinite(offsetSeconds) || offsetSeconds < 0 || offsetSeconds > 86_400) {
      return json({ error: "invalid_request" }, 400);
    }
    points.push({ coordinates, offsetSeconds, label: index === 0 ? "출발지"
      : index === input.length - 1 ? "목적지" : `경로 주요 지점 ${index}` });
  }
  const [weather, merges] = await Promise.all([routeForecast(points), spatialRouteContext(spatialRoute)]);
  return json({ weather, merges });
}
