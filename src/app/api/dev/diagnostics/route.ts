import { requestAccidents, requestCarRoute, requestWeather } from "@/lib/server/clients";
import {
  accidentCredential, accidentProducts, directoryStatuses, regionStatus, tmapCredential, weatherCredential,
  type AccidentProduct,
} from "@/lib/server/env";

export const runtime = "nodejs";

const sources = ["tmap", ...accidentProducts, "kma"] as const;
type Source = (typeof sources)[number];
const recent = new Map<Source, number>();
const accidentAreas: Record<AccidentProduct, readonly [string, string]> = {
  freezing: ["11", "740"],
  lawViolation: ["43", "111"],
  schoolZone: ["11", "500"],
  localGovernment: ["42", "130"],
  pedestrian: ["11", "680"],
};

function visible(request: Request) {
  return process.env.NODE_ENV === "development"
    && process.env.RDN_ENABLE_API_DIAGNOSTICS === "1"
    && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(request.headers.get("host") ?? "")
    && !request.headers.has("origin");
}

function respond(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function credentialStatus(source: Source) {
  const credential = source === "tmap" ? tmapCredential()
    : source === "kma" ? weatherCredential() : accidentCredential(source);
  return "issue" in credential ? credential.issue : "configured";
}

export async function GET(request: Request) {
  if (!visible(request)) return respond({ status: "not_found" }, 404);
  return respond({
    region: regionStatus(),
    directories: await directoryStatuses(),
    credentials: Object.fromEntries(sources.map((source) => [source, credentialStatus(source)])),
  });
}

function runProbe(source: Source) {
  if (source === "tmap") {
    return requestCarRoute({
      startX: 126.978, startY: 37.5665, endX: 126.9828, endY: 37.5704, searchOption: 3,
    }, true);
  }
  if (source === "kma") {
    // Query the previous completed hour in Korea to allow for publication delay.
    const korea = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    return requestWeather({
      base_date: korea.slice(0, 10).replaceAll("-", ""), base_time: korea.slice(11, 13) + "00",
      nx: "55", ny: "127", numOfRows: 1,
    }, true);
  }
  const product: AccidentProduct = source;
  const [siDo, guGun] = accidentAreas[product];
  return requestAccidents(product, {
    searchYearCd: "2023", siDo, guGun, numOfRows: 1, pageNo: 1,
  }, true);
}

export async function POST(request: Request) {
  if (!visible(request)) return respond({ status: "not_found" }, 404);
  if (request.headers.get("x-rdn-diagnostic") !== "1") return respond({ status: "invalid_request" }, 400);
  const selected = new URL(request.url).searchParams.get("source");
  const source = sources.find((candidate) => candidate === selected);
  if (!source) return respond({ status: "invalid_source" }, 400);

  const credential = credentialStatus(source);
  if (credential !== "configured") return respond({ source, status: credential }, 503);
  if (regionStatus() === "invalid_region") return respond({ source, status: "invalid_region" }, 503);
  const now = Date.now();
  if ((recent.get(source) ?? 0) > now - 60_000) return respond({ source, status: "cooldown" }, 429);
  recent.set(source, now);

  try {
    const result = await runProbe(source);
    if ("configuration" in result) return respond({ source, status: result.configuration }, 503);
    return respond({ source, ...result.observation });
  } catch {
    console.warn("[rdn diagnostics]", { source, status: "internal_error" });
    return respond({ source, status: "internal_error" }, 500);
  }
}
