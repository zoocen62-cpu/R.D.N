import "server-only";
import { createHash } from "node:crypto";
import { createPedestrianAccidentRequest } from "../taas/pedestrian-request";
import { accidentCredential, queryCredential, tmapCredential, weatherCredential, type AccidentProduct } from "./env";
import { inspectPublicData, numericCode, record, requestUpstream, type Inspection } from "./upstream";

const accidentPaths = {
  freezing: "frequentzoneFreezing/getRestFrequentzoneFreezing",
  lawViolation: "frequentzoneLgrViolt/getRestFrequentzoneLgrViolt",
  schoolZone: "schoolzoneChild/getRestSchoolzoneChild",
  localGovernment: "frequentzoneLg/getRestFrequentzoneLg",
};

const koroadPaths = {
  freezing: "freezing",
  lawViolation: "lgrViolt",
  schoolZone: "schoolzone/child",
  localGovernment: "lg",
};

const policies = {
  route: { budget: 100, cacheMs: 0, retryGet: false },
  accident: { budget: 100, cacheMs: 0, retryGet: true },
  pedestrian: { budget: 20, cacheMs: 0, retryGet: true },
  weather: { budget: 100, cacheMs: 60_000, retryGet: true },
};

export function inspectTmap(body: unknown): Inspection {
  const payload = record(body);
  const error = record(payload?.error);
  const code = numericCode(error?.code ?? payload?.resultCode);
  if (error || code) return { status: "service_error", serviceCode: code };
  if (payload?.type !== "FeatureCollection" || !Array.isArray(payload.features)) {
    return { status: "invalid_response", serviceCode: null };
  }
  return { status: payload.features.length ? "ok" : "no_data", serviceCode: null };
}

export function requestCarRoute(
  query: { startX: number; startY: number; endX: number; endY: number; searchOption?: 0 | 2 | 3 },
  diagnostic = false,
) {
  const credential = tmapCredential();
  if ("issue" in credential) return { configuration: credential.issue };
  const request = new Request("https://apis.openapi.sk.com/tmap/routes?version=1", {
    method: "POST",
    headers: { appKey: credential.key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...query, reqCoordType: "WGS84GEO", resCoordType: "WGS84GEO", sort: "index", trafficInfo: "Y" }),
  });
  return requestUpstream({ source: "tmap", request, policy: policies.route, inspect: inspectTmap, diagnostic });
}

export function requestAccidents(
  product: AccidentProduct,
  query: { searchYearCd: string; siDo: string; guGun: string; numOfRows: number; pageNo: number },
  diagnostic = false,
) {
  const credential = accidentCredential(product);
  if ("issue" in credential) return { configuration: credential.issue };
  const key = queryCredential(credential.key);
  if (product === "pedestrian") {
    const request = createPedestrianAccidentRequest(query, key);
    return requestUpstream({ source: product, request, policy: policies.pedestrian, inspect: inspectPublicData, diagnostic });
  }
  const koroad = credential.issuer === "koroad";
  const url = new URL(koroad
    ? `https://opendata.koroad.or.kr/data/rest/frequentzone/${koroadPaths[product]}`
    : `https://apis.data.go.kr/B552061/${accidentPaths[product]}`);
  // The KOROAD reference tables specify these names, including their casing.
  url.search = new URLSearchParams({
    [koroad ? "authKey" : "ServiceKey"]: key, searchYearCd: query.searchYearCd, siDo: query.siDo, guGun: query.guGun,
    numOfRows: String(query.numOfRows), pageNo: String(query.pageNo), type: "json",
  }).toString();
  return requestUpstream({ source: product, request: new Request(url), policy: policies.accident, inspect: inspectPublicData, diagnostic });
}

export function requestWeather(
  query: { base_date: string; base_time: string; nx: string; ny: string; numOfRows: number },
  diagnostic = false,
  operation: "getUltraSrtNcst" | "getVilageFcst" = "getUltraSrtNcst",
) {
  const credential = weatherCredential();
  if ("issue" in credential) return { configuration: credential.issue };
  const hub = credential.issuer === "kma-apihub";
  const host = hub ? "https://apihub.kma.go.kr/api/typ02/openApi" : "https://apis.data.go.kr/1360000";
  const url = new URL(`${host}/VilageFcstInfoService_2.0/${operation}`);
  const params = new URLSearchParams({
    ...query, numOfRows: String(query.numOfRows), pageNo: "1", dataType: "JSON",
  });
  const fingerprint = createHash("sha256").update(credential.key).digest("hex");
  const cacheKey = `weather:${operation}:${credential.issuer}:${fingerprint}:${params}`;
  params.set(hub ? "authKey" : "serviceKey", queryCredential(credential.key));
  url.search = params.toString();
  return requestUpstream({
    source: "kma", request: new Request(url), policy: policies.weather, inspect: inspectPublicData, diagnostic, cacheKey,
  });
}
