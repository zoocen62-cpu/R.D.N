import "server-only";
import { Pool, type PoolClient } from "pg";
import type { CarRoute } from "../car-routes";
import type { MergeAnalysis, MergeContext } from "../route-traffic";
import { decodeRoadId, roadIdEncoding } from "../spatial-id";
import { matchSpatialSamples, type SpatialSample } from "./postgis-match";
import { nationalJunctionQuery, nationalRouteCandidatesQuery, nationalTopologyQuery, routeCandidatesQuery, topologyQuery } from "./postgis-queries";
import type { SpatialProvider } from "./spatial-provider";

type ProviderMode = "postgis-poc" | "postgis";
const pools = new Map<ProviderMode, Pool>();
function connectionPool(mode: ProviderMode) {
  const existing = pools.get(mode);
  if (existing) return existing;
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") throw new Error("invalid_database_protocol");
  if (!url.hostname.endsWith(".neon.tech") || !url.hostname.split(".")[0].endsWith("-pooler")
    || url.pathname !== "/easydrive" || !["require","verify-ca","verify-full"].includes(url.searchParams.get("sslmode") ?? "")) {
    throw new Error("invalid_pooled_database");
  }
  const role = decodeURIComponent(url.username);
  if (mode === "postgis" && role !== "easydrive_runtime") throw new Error("runtime_role_required");
  if (process.env.VERCEL && role === "easydrive_owner") throw new Error("owner_runtime_rejected");
  // node-postgres URL SSL options would replace the explicit certificate validation configuration.
  url.search = "";
  const pool = new Pool({ connectionString: url.href, ssl: { rejectUnauthorized: true }, enableChannelBinding: true,
    max: 2, allowExitOnIdle: true, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 4_000, query_timeout: 5_000 });
  pool.on("error", () => console.warn("[rdn spatial]", { provider: mode, status: "idle_connection_failed" }));
  pools.set(mode, pool);
  return pool;
}

type TopologyRows = {
  nodes: { node: number; kind: number; arms: number }[];
  turns: { node_id: number; incoming_link_id: number; outgoing_link_id: number; association_status: string }[];
  multilink: { link_id: number; association_status: string }[];
  signs: { layer: string; source_id: string; kind: string; distance: number; intersects: boolean; meters: number }[];
};
type Topology = {
  nodes: { sourceId: string; kind: number; arms: number }[];
  turns: { nodeId: string; incomingLinkId: string; outgoingLinkId: string; associationStatus: string }[];
  multilink: { linkId: string; associationStatus: string }[];
  signs: TopologyRows["signs"];
};
export type SpatialInspection = {
  result: MergeAnalysis;
  matches?: ReturnType<typeof matchSpatialSamples>;
  topology?: Topology;
  metrics: { connectMs?: number; candidateMs?: number; topologyMs?: number; queryResultBytes?: number; totalMs: number;
    roundtripMs?: number; candidateServerMs?: number; topologyServerMs?: number; postmasterAgeSeconds?: number;
    sqlstate?: string; sqlPosition?: number };
};

type Inspection = Omit<SpatialInspection,"metrics">;
type Matches = ReturnType<typeof matchSpatialSamples>;

async function nationalMerges(client: PoolClient, route: CarRoute, matches: Matches, nodes: TopologyRows["nodes"]) {
  const arms = new Map(nodes.map((node) => [node.node, node.arms]));
  const requests = route.points.flatMap((action) => {
    const at = action.distanceAlongRouteMeters;
    const maneuver = action.turn.maneuver;
    if (at == null || (maneuver !== "entrance" && maneuver !== "exit" && maneuver !== "branch")) return [];
    const nearby = matches.filter(({ group, meters }) => group === action.continuityGroup && Math.abs(meters - at) <= 60);
    const before = nearby.findLast(({ meters }) => meters < at);
    const after = nearby.find(({ meters }) => meters > at);
    if (before?.status !== "verified" || after?.status !== "verified" || !before.candidate || !after.candidate) return [];
    const a = before.candidate, b = after.candidate;
    if (a.id === b.id || a.to !== b.from) return [];
    return [{ sequence: action.sequence, node: a.to, incoming: a.id, outgoing: b.id, arms: arms.get(a.to) ?? 0,
      ...action.coordinates }];
  });
  if (!requests.length) return [];
  const { rows } = await client.query<{ sequence: number; node: number; incoming: number; outgoing: number;
    arms: number; nearbySigns: number }>(nationalJunctionQuery, [JSON.stringify(requests)]);
  return rows.map((row): MergeContext => ({ sequence: row.sequence, nodeId: decodeRoadId(row.node),
    approachLink: decodeRoadId(row.incoming), exitLink: decodeRoadId(row.outgoing), adjacentArms: row.arms,
    nearbySigns: row.nearbySigns, verification: "verified" }));
}

async function inspect(client: PoolClient, geometry: string, route: CarRoute, metrics: SpatialInspection["metrics"],
  profile: boolean, mode: ProviderMode): Promise<Inspection> {
  const national = mode === "postgis";
  const candidatesSql = national ? nationalRouteCandidatesQuery : routeCandidatesQuery;
  const topologySql = national ? nationalTopologyQuery : topologyQuery;
  const candidateParams = [geometry,roadIdEncoding.version];
  let start = performance.now();
  const { rows: [data] } = await client.query<{ samples_requested: number; samples: SpatialSample[];
    metadata: Record<string,string> | null }>(candidatesSql,candidateParams);
  metrics.candidateMs = performance.now()-start;
  metrics.queryResultBytes = Buffer.byteLength(JSON.stringify(data));
  const release = data.metadata?.source_release;
  if (!data.samples_requested || data.samples_requested > 1800 || data.samples.some((sample) => sample.candidates.length > 80)) {
    return { result: { status: "analysis_unavailable", points: [], release } };
  }
  if (!data.samples.some((sample) => sample.candidates.length)) {
    return { result: { status: national ? "data_unverified" : "outside_sample", points: [], release,
      ...(national ? { coverage: "nationwide" } : {}) } };
  }
  const matches = matchSpatialSamples(data.samples);
  const pairs = matches.slice(1).flatMap((current,i) => {
    const previous = matches[i];
    if (current.group !== previous.group || current.status !== "verified" || previous.status !== "verified"
      || !current.candidate || !previous.candidate || previous.candidate.to !== current.candidate.from
      || previous.candidate.id === current.candidate.id) return [];
    return [{ incoming: previous.candidate.id, outgoing: current.candidate.id, node: previous.candidate.to }];
  });
  const links = [...new Set(matches.flatMap(({ status,candidate }) => status === "verified" && candidate ? [candidate.id] : []))];
  const topologyParams = [geometry,JSON.stringify(pairs),JSON.stringify(links)];
  start = performance.now();
  const { rows: [topologyRows] } = await client.query<TopologyRows>(topologySql,topologyParams);
  const points = national ? await nationalMerges(client, route, matches, topologyRows.nodes) : [];
  metrics.topologyMs = performance.now()-start;
  metrics.queryResultBytes += Buffer.byteLength(JSON.stringify(topologyRows));
  if (profile) {
    const execution = async (sql: string, params: string[]) => {
      const { rows } = await client.query<{ "QUERY PLAN": { "Execution Time": number }[] }>(
        "EXPLAIN (ANALYZE, FORMAT JSON) " + sql, params);
      return rows[0]["QUERY PLAN"][0]["Execution Time"];
    };
    metrics.candidateServerMs = await execution(candidatesSql,candidateParams);
    metrics.topologyServerMs = await execution(topologySql,topologyParams);
  }
  const topology: Topology = {
    nodes: topologyRows.nodes.map(({ node,kind,arms }) => ({ sourceId: decodeRoadId(node),kind,arms })),
    turns: topologyRows.turns.map((row) => ({ nodeId: decodeRoadId(row.node_id), incomingLinkId: decodeRoadId(row.incoming_link_id),
      outgoingLinkId: decodeRoadId(row.outgoing_link_id), associationStatus: row.association_status })),
    multilink: topologyRows.multilink.map((row) => ({ linkId: decodeRoadId(row.link_id), associationStatus: row.association_status })),
    signs: topologyRows.signs,
  };
  // A subset can omit competing links, arms and signs. Candidate evidence from it cannot activate driving guidance.
  const junctions = route.points.filter(({ turn }) => turn.maneuver === "entrance" || turn.maneuver === "exit" || turn.maneuver === "branch");
  const unverified = national ? !points.length && (junctions.length > 0 || matches.some((row) => row.status !== "verified"))
    : junctions.length > 0 || matches.some((row) => row.status !== "verified") || topology.signs.length > 0;
  return { result: { status: unverified ? "data_unverified" : "ok", release, coverage: national ? "nationwide" : "sample", points }, matches, topology };
}

export async function inspectPostgisRoute(route: CarRoute, profile: boolean | "startup" = false,
  mode: ProviderMode = "postgis-poc"): Promise<SpatialInspection> {
  const start = performance.now();
  const metrics: SpatialInspection["metrics"] = { totalMs: 0 };
  let result: Inspection = { result: { status: "analysis_unavailable", points: [] } };
  let client: PoolClient | undefined;
  let reusable = false;
  const coordinates = route.segments.reduce((count,segment) => count + segment.coordinates.length,0);
  if (!coordinates || coordinates > 12_000) return { ...result,metrics };
  try {
    client = await connectionPool(mode).connect();
    metrics.connectMs = performance.now()-start;
    await client.query("BEGIN READ ONLY; SET LOCAL statement_timeout = '3500ms'");
    if (profile) {
      const roundtrip = performance.now();
      const { rows: [timing] } = await client.query<{ age: number }>(
        "SELECT extract(epoch FROM clock_timestamp()-pg_postmaster_start_time())::float8 AS age");
      metrics.roundtripMs = performance.now()-roundtrip;
      metrics.postmasterAgeSeconds = timing.age;
    }
    const geometry = JSON.stringify(route.segments.flatMap((segment,ordinal) => {
      const start = segment.vertexDistancesMeters[0], end = segment.vertexDistancesMeters.at(-1);
      if (segment.coordinates.length < 2 || !Number.isFinite(start) || typeof end !== "number" || !Number.isFinite(end)) return [];
      return [{ ordinal, continuity: segment.continuityGroup, start_m: start, end_m: end, name: segment.name,
        facility: segment.facilityType,shape: { type: "LineString", coordinates: segment.coordinates.map(({lon,lat}) => [lon,lat]) } }];
    }));
    result = await inspect(client,geometry,route,metrics,profile === true,mode);
    await client.query("ROLLBACK");
    reusable = true;
  } catch (error) {
    const details = error as { code?: string; position?: string };
    if (typeof details.code === "string" && /^[A-Z0-9]{5}$/.test(details.code)) metrics.sqlstate = details.code;
    if (typeof details.position === "string" && /^\d+$/.test(details.position)) metrics.sqlPosition = Number(details.position);
    result = { result: { status: client ? "query_failed" : "connection_failed", points: [] } };
  } finally {
    client?.release(!reusable);
    metrics.totalMs = performance.now()-start;
    console.info("[rdn spatial]", { provider: mode, status: result.result.status, ...metrics });
  }
  return { ...result,metrics };
}

export const postgisProvider: SpatialProvider = {
  async analyze(route) {
    return (await inspectPostgisRoute(route)).result;
  },
};

export const nationalPostgisProvider: SpatialProvider = {
  async analyze(route) {
    return (await inspectPostgisRoute(route, false, "postgis")).result;
  },
};
