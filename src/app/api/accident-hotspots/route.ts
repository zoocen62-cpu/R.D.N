import { readCoordinates, type Coordinates } from "@/lib/places";
import { queryRouteHotspots } from "@/lib/server/accident-hotspots";
import { record } from "@/lib/server/upstream";

export const runtime = "nodejs";
export const maxDuration = 60;

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if (site === "cross-site" || (origin && origin !== new URL(request.url).origin
    && origin !== `https://${request.headers.get("host")}` && origin !== `http://${request.headers.get("host")}`)) {
    return json({ error: "cross_origin" }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return json({ error: "invalid_request" }, 415);
  const raw = await request.text().catch(() => "");
  if (!raw || raw.length > 1_200_000) return json({ error: "invalid_request" }, 400);
  let paths: unknown;
  try { paths = record(JSON.parse(raw))?.paths; } catch { return json({ error: "invalid_request" }, 400); }
  if (!Array.isArray(paths) || !paths.length || paths.length > 2000) return json({ error: "invalid_request" }, 400);
  const parsed: Coordinates[][] = [];
  let count = 0;
  for (const path of paths) {
    if (!Array.isArray(path) || path.length < 2 || (count += path.length) > 25_000) return json({ error: "invalid_request" }, 400);
    const points: Coordinates[] = [];
    for (const input of path) {
      const value = record(input);
      const point = readCoordinates(value?.lat, value?.lon);
      if (!point || point.lat < 32 || point.lat > 40 || point.lon < 124 || point.lon > 132) return json({ error: "invalid_request" }, 400);
      points.push(point);
    }
    parsed.push(points);
  }
  const result = queryRouteHotspots(parsed);
  return result ? json(await result) : json({ error: "busy" }, 429);
}
