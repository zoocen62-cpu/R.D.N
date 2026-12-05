import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({ resolve(specifier, context, next) {
  if (specifier === "server-only") return { url: "data:text/javascript,export{}", shortCircuit: true };
  if (specifier.startsWith("@/")) return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
  if (context.parentURL?.endsWith(".ts") && specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
    return next(`${specifier}.ts`,context);
  }
  return next(specifier,context);
} });
const { encodeRoadId, decodeRoadId } = await import("../src/lib/spatial-id.ts");
const { matchSpatialSamples } = await import("../src/lib/server/postgis-match.ts");
const { spatialRouteContext } = await import("../src/lib/server/spatial-provider.ts");
const { POST: routeConditions } = await import("../src/app/api/route-conditions/route.ts");
const { POST: tmap } = await import("../src/app/api/tmap/route.ts");
const { verifySpatialReceipt } = await import("../src/lib/server/route-handoff.ts");

test("remaining 32-bit road ID domain round-trips without JS precision loss", () => {
  for (const source of ["1000000301","1000001301","2147483648","4180315800","4180390300","4294967295"]) {
    assert.equal(decodeRoadId(encodeRoadId(source)),source);
  }
  for (const source of ["0100000000","4294967296","42949672960","123x567890","123"]) {
    assert.throws(() => encodeRoadId(source),RangeError);
  }
  assert.throws(() => decodeRoadId(2147483648),RangeError);
});

test("connected directed candidates win, parallel near ties and empty coverage stay unverified", () => {
  const id = (digit) => encodeRoadId("100000030" + digit);
  const candidate = (key,from,to,along,distance=4) => ({ id:id(key),from:id(from),to:id(to),along,distance,
    angle:0,length:40,name:"테스트길",route_name:"테스트길",kind:0,facility:0 });
  const a=candidate(1,5,6,30), b=candidate(2,6,7,10), c=candidate(3,6,7,10);
  const sample=(meters,candidates)=>({group:0,meters,candidates});
  assert.deepEqual(matchSpatialSamples([sample(12,[a]),sample(36,[b])]).map((x)=>x.status),["verified","verified"]);
  assert.equal(matchSpatialSamples([sample(12,[a]),sample(36,[b,c])])[1].status,"uncertain");
  assert.equal(matchSpatialSamples([sample(0,[])])[0].status,"unconfirmed");
});

test("PostGIS PoC cannot be selected in Vercel production and absent routes do not open connections", async () => {
  const before = { provider:process.env.SPATIAL_DB_PROVIDER, env:process.env.VERCEL_ENV };
  try {
    process.env.SPATIAL_DB_PROVIDER="postgis-poc";
    process.env.VERCEL_ENV="production";
    assert.equal((await spatialRouteContext()).status,"expired");
    assert.equal((await spatialRouteContext({id:"source"})).status,"unavailable");
  } finally {
    if (before.provider===undefined) delete process.env.SPATIAL_DB_PROVIDER; else process.env.SPATIAL_DB_PROVIDER=before.provider;
    if (before.env===undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV=before.env;
  }
});

test("nationwide PostGIS rejects the admin login before connecting", async () => {
  const provider = process.env.SPATIAL_DB_PROVIDER;
  const url = process.env.DATABASE_URL;
  try {
    process.env.SPATIAL_DB_PROVIDER = "postgis";
    process.env.DATABASE_URL = "postgresql://easydrive_owner@invalid-pooler.neon.tech/easydrive?sslmode=require";
    const result = await spatialRouteContext({ id: "role-test", segments: [{ coordinates: [{ lat: 37, lon: 127 }] }] });
    assert.equal(result.status, "connection_failed");
    assert.deepEqual(result.points, []);
  } finally {
    if (provider === undefined) delete process.env.SPATIAL_DB_PROVIDER;
    else process.env.SPATIAL_DB_PROVIDER = provider;
    if (url === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = url;
  }
});

test("a separate Vercel route handler accepts a signed route without a memory cache entry", async () => {
  const keys = ["TMAP_API_KEY", "VERCEL", "SPATIAL_DB_PROVIDER"];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const previousFetch = globalThis.fetch;
  try {
    process.env.TMAP_API_KEY = "spatial-receipt-test-fixture";
    process.env.VERCEL = "1";
    process.env.SPATIAL_DB_PROVIDER = "test-provider-disabled";
    const start = { lat: 37, lon: 127 }, end = { lat: 37.002, lon: 127 };
    globalThis.fetch = async (request) => {
      assert.equal(new URL(request.url).pathname, "/tmap/routes");
      return Response.json({ type: "FeatureCollection", features: [
        { geometry: { type: "Point", coordinates: [start.lon, start.lat] },
          properties: { pointType: "S", turnType: 200, totalDistance: 222, totalTime: 30 } },
        { geometry: { type: "LineString", coordinates: [[start.lon, start.lat], [end.lon, end.lat]] },
          properties: { distance: 222, time: 30 } },
      ] });
    };
    const requestHeaders = { "content-type": "application/json", origin: "https://rdn.example" };
    const comparison = await tmap(new Request("https://rdn.example/api/tmap", {
      method: "POST", headers: requestHeaders, body: JSON.stringify({ mode: "route", start, end }),
    }));
    assert.equal(comparison.status, 200);
    const result = await comparison.json();
    const [route] = result.routes;
    const receipt = result.spatialReceipts[route.id];
    assert.ok(receipt);
    const request = (handoff) => routeConditions(new Request("https://rdn.example/api/route-conditions", {
      method: "POST",
      headers: requestHeaders,
      body: JSON.stringify({ routeId: route.id, roadOnly: true, ...handoff }),
    }));
    const unknown = await request({});
    assert.equal((await unknown.json()).merges.status, "expired");
    const verified = await request({ route, receipt });
    assert.equal(verified.status, 200);
    assert.equal((await verified.json()).merges.status, "unavailable");
    const altered = await request({ route: { ...route, segments: [] }, receipt });
    assert.equal(altered.status, 400);
    const now = Date.parse(route.source.trafficSnapshot.retrievedAt);
    assert.equal(verifySpatialReceipt("b".repeat(64), route, receipt, now).status, "invalid");
    assert.equal(verifySpatialReceipt(route.id, route, receipt, now + 15 * 60_000).status, "expired");
  } finally {
    globalThis.fetch = previousFetch;
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});
