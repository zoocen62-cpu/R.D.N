import "server-only";
import type { CarRoute } from "../car-routes";
import type { MergeAnalysis } from "../route-traffic";
import { localMergeContext } from "./merge-context";

export interface SpatialProvider {
  analyze(route: CarRoute): Promise<MergeAnalysis>;
}

const pending = new Map<string, Promise<MergeAnalysis>>();

export async function spatialRouteContext(route?: CarRoute): Promise<MergeAnalysis> {
  if (!route) return { status: "expired", points: [] };
  const provider = process.env.SPATIAL_DB_PROVIDER ?? "sqlite";
  if (provider === "sqlite") {
    const start = performance.now();
    const result = await localMergeContext(route);
    console.info("[rdn spatial]", { provider, status: result.status, totalMs: performance.now()-start });
    return result;
  }
  if (provider !== "postgis" && (provider !== "postgis-poc" || process.env.VERCEL_ENV === "production")) {
    return { status: "unavailable", points: [] };
  }
  const existing = pending.get(route.id);
  if (existing) return existing;
  if (pending.size >= 2) return { status: "analysis_unavailable", points: [] };
  const job = import("./postgis-provider").then(async ({ postgisProvider, nationalPostgisProvider }) => {
    const result = await (provider === "postgis" ? nationalPostgisProvider : postgisProvider).analyze(route);
    return result;
  }).catch((): MergeAnalysis => ({ status: "analysis_unavailable", points: [] })).finally(() => pending.delete(route.id));
  pending.set(route.id, job);
  return job;
}
