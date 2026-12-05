import "server-only";

export type Failure = "http_error" | "authentication_error" | "service_error"
  | "invalid_response" | "timeout" | "network_error" | "rate_limited";

export type Observation = {
  status: "ok" | "no_data" | Failure;
  httpStatus: number | null;
  serviceCode: string | null;
};

export type Inspection = Pick<Observation, "status" | "serviceCode">;
type Result = { observation: Observation; data?: unknown; requests: number };
type Policy = { budget: number; cacheMs: number; retryGet: boolean };

const day = 24 * 60 * 60 * 1000;
const budgets = new Map<string, { used: number; resetAt: number; blockedUntil: number }>();
const cache = new Map<string, { result: Result; expires: number }>();
const inflight = new Map<string, Promise<Result>>();

export function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function numericCode(value: unknown) {
  const code = typeof value === "number" || typeof value === "string" ? String(value) : "";
  return /^\d{2,4}$/.test(code) ? code : null;
}

function takeSlot(source: string, max: number) {
  const now = Date.now();
  let state = budgets.get(source);
  if (!state || state.resetAt <= now) {
    state = { used: 0, resetAt: now + day, blockedUntil: 0 };
    budgets.set(source, state);
  }
  if (state.used >= max || state.blockedUntil > now) return false;
  state.used++;
  return true;
}

function blockTemporarily(source: string, retryAfter: string | null) {
  const seconds = Number(retryAfter || "60");
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter ?? "") - Date.now();
  const state = budgets.get(source);
  if (state) state.blockedUntil = Date.now() + Math.min(day, Math.max(60_000, delay || 0));
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // Public data gateways can return an XML error for a JSON request.
    const gatewayCode = text.match(/<returnReasonCode>\s*(\d{2,4})\s*<\/returnReasonCode>/i)?.[1];
    const resultCode = text.match(/<resultCode>\s*(\d{2,4})\s*<\/resultCode>/i)?.[1];
    return gatewayCode || resultCode ? { gatewayCode, resultCode } : undefined;
  }
}

function gatewayStatus(code: string): Failure {
  if (["20", "21", "30", "31", "32"].includes(code)) return "authentication_error";
  return ["22", "23"].includes(code) ? "rate_limited" : "service_error";
}

export function inspectPublicData(body: unknown): Inspection {
  const root = record(body);
  const openError = record(record(root?.OpenAPI_ServiceResponse)?.cmmMsgHeader);
  const gateway = numericCode(root?.gatewayCode ?? openError?.returnReasonCode);
  if (gateway) return { status: gateway === "03" ? "no_data" : gatewayStatus(gateway), serviceCode: gateway };
  const response = record(root?.response);
  const header = record(response?.header) ?? record(root?.header) ?? root;
  const code = numericCode(header?.resultCode);
  if (code === "03") return { status: "no_data", serviceCode: code };
  if (!code) return { status: "invalid_response", serviceCode: null };
  if (code !== "00" && code !== "0000") return { status: gatewayStatus(code), serviceCode: code };
  const payload = record(response?.body) ?? record(root?.body) ?? root;
  const total = payload?.totalCount;
  if (total === 0 || total === "0") return { status: "no_data", serviceCode: code };
  if (!payload || (!("items" in payload) && !("totalCount" in payload))) {
    return { status: "invalid_response", serviceCode: code };
  }
  return { status: "ok", serviceCode: code };
}

async function run(
  source: string, request: Request, policy: Policy, inspect: (body: unknown) => Inspection, diagnostic: boolean,
  readPng: boolean,
): Promise<Result> {
  const maxAttempts = !diagnostic && request.method === "GET" && policy.retryGet ? 2 : 1;
  let observation: Observation = { status: "network_error", httpStatus: null, serviceCode: null };
  let requests = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 250));
    if (!takeSlot(source, policy.budget)) {
      observation = { status: "rate_limited", httpStatus: null, serviceCode: null };
      break;
    }

    const timeout = AbortSignal.timeout(diagnostic ? 8000 : 5000);
    let httpStatus: number | null = null;
    try {
      requests++;
      const response = await fetch(request.clone(), { signal: timeout, cache: "no-store", redirect: "error" });
      httpStatus = response.status;
      const body = readPng && response.headers.get("content-type")?.split(";")[0] === "image/png"
        ? await response.arrayBuffer() : parseBody(await response.text());
      const parsed = inspect(body);
      observation = { ...parsed, httpStatus };
      if (httpStatus === 429) observation.status = "rate_limited";
      else if (httpStatus === 401 || httpStatus === 403) observation.status = "authentication_error";
      else if (httpStatus === 204) observation.status = "no_data";
      else if (!response.ok && !["authentication_error", "rate_limited", "service_error"].includes(parsed.status)) {
        observation.status = "http_error";
      }
      if (observation.status === "ok" || observation.status === "no_data") {
        return { observation, data: observation.status === "ok" ? body : undefined, requests };
      }
      if (observation.status === "rate_limited") blockTemporarily(source, response.headers.get("retry-after"));
      if (!([502, 503, 504].includes(httpStatus) && observation.status === "http_error")) break;
    } catch {
      observation = { status: timeout.aborted ? "timeout" : "network_error", httpStatus, serviceCode: null };
    }
  }

  console.warn("[rdn upstream]", { source, ...observation });
  return { observation, requests };
}

export async function requestUpstream(options: {
  source: string;
  request: Request;
  policy: Policy;
  inspect: (body: unknown) => Inspection;
  diagnostic?: boolean;
  cacheKey?: string;
  readPng?: boolean;
}): Promise<Result> {
  const { source, request, policy, inspect, diagnostic = false, cacheKey, readPng = false } = options;
  if (diagnostic || !cacheKey || !policy.cacheMs) return run(source, request, policy, inspect, diagnostic, readPng);
  const existing = cache.get(cacheKey);
  if (existing && existing.expires > Date.now()) return existing.result;
  const pending = inflight.get(cacheKey);
  if (pending) return pending;

  const job = run(source, request, policy, inspect, false, readPng).then((result) => {
    if (result.observation.status === "ok") {
      if (cache.size >= 128) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      cache.set(cacheKey, { result, expires: Date.now() + policy.cacheMs });
    }
    return result;
  }).finally(() => inflight.delete(cacheKey));

  inflight.set(cacheKey, job);
  return job;
}
