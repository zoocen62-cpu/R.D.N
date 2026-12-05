import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { performance } from "node:perf_hooks";

registerHooks({ resolve(specifier, context, next) {
  if (specifier === "server-only") return { url: "data:text/javascript,export{}", shortCircuit: true };
  if (context.parentURL?.endsWith(".ts") && specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
    return next(`${specifier}.ts`,context);
  }
  return next(specifier,context);
} });

const mode = process.env.SPATIAL_DB_PROVIDER;
const national = mode === "postgis";
if ((mode !== "postgis-poc" && !national) || !process.argv[2] || process.env.VERCEL) {
  throw new Error("Explicit local PoC setting and casebook required");
}
const { inspectPostgisRoute } = await import("../../src/lib/server/postgis-provider.ts");
const { analyzeDrivingEvents, calculateActionMargin } = await import("../../src/lib/action-margin.ts");
const { analyzeDifficulty } = await import("../../src/lib/driving-difficulty.ts");
const { recommendRoutes } = await import("../../src/lib/route-recommendation.ts");
const { defaultPreferences } = await import("../../src/lib/driver-preferences.ts");
const casebook = JSON.parse(readFileSync(process.argv[2],"utf8"));
const metrics = [];
const cases = {};
const summarize = (events) => events.map((e) => ({
  kind:e.kind, complexMerge:e.complexMerge, congestion:e.confirmedCongestedMerge,
  margin: e.meters == null ? null : calculateActionMargin(e,Math.max(e.meters-100,0),null)?.requiredMeters,
}));

const coldPair = process.argv.includes("--cold-pair");
const entries = coldPair ? [["merge",casebook.merge]] : Object.entries(casebook);
for (const [key,entry] of entries) {
  const inspected = await inspectPostgisRoute(entry.route,national ? (coldPair ? "startup" : false) : true,mode);
  const { result, matches=[], topology } = inspected;
  assert.ok(["ok","data_unverified","outside_sample"].includes(result.status),`${key}: ${result.status}`);
  if (key === "outside" && !national) assert.equal(result.status,"outside_sample");
  const aligned = entry.match.samples.length === matches.length;
  const matchCount = aligned ? matches.filter((r,i) => r.sourceId === (entry.match.samples[i].candidate?.link_id ?? null)).length : null;
  const stateCount = aligned ? matches.filter((r,i) => r.status === entry.match.samples[i].status).length : null;
  const deviations = matches.flatMap((r,i) => {
    const source = entry.match.samples[i]?.candidate;
    return source?.link_id === r.sourceId && r.candidate ? [Math.abs(r.candidate.distance-source.offset)] : [];
  });
  const sqliteResult = { status:"ok", points:entry.merge };
  const sqliteAction=summarize(analyzeDrivingEvents(entry.route,undefined,sqliteResult));
  const postgisAction=summarize(analyzeDrivingEvents(entry.route,undefined,result));
  const actionSame = JSON.stringify(sqliteAction)===JSON.stringify(postgisAction);
  const sqliteSignIds=Object.entries(entry.signs).flatMap(([layer,items])=>items.nearby.map((item)=>layer+":"+item.source_row)).sort();
  const postgresSignIds=(topology?.signs ?? []).map((item)=>item.layer+":"+item.source_id).sort();
  const difficulty=analyzeDifficulty(entry.route);
  cases[key] = { status:result.status, sqliteSamples:entry.match.samples.length,sampleCount:matches.length,matchCount,stateCount,
    maxAlignedOffsetDeltaMeters: deviations.length ? Math.max(...deviations) : null,
    sqliteMergeCount:entry.merge.length,postgisGuideMergeCount:result.points.length,actionSame,
    mergeIdentitySame:JSON.stringify(entry.merge.map(p=>[p.sequence,p.nodeId,p.approachLink,p.exitLink,p.adjacentArms,p.nearbySigns]))
      ===JSON.stringify(result.points.map(p=>[p.sequence,p.nodeId,p.approachLink,p.exitLink,p.adjacentArms,p.nearbySigns])),
    actionMargins: { sqlite: sqliteAction.map(e=>e.margin), postgis: postgisAction.map(e=>e.margin) },
    actionDifferences:actionSame?undefined:{sqliteAction,postgisAction},
    sqliteTurnRecords:entry.match.turn_records.length,postgisTurnRecords:topology?.turns.length ?? 0,
    postgisMultilinkRecords:topology?.multilink.length ?? 0,
    nodeArms:topology?.nodes.map(({sourceId,arms})=>({id:sourceId,arms})),
    signIdSetsEqual:JSON.stringify(sqliteSignIds)===JSON.stringify(postgresSignIds),
    sqliteSignCount:sqliteSignIds.length,postgisSignCount:postgresSignIds.length,
    difficultyScore:difficulty.availableScore, difficultyLevel:difficulty.level };
  metrics.push(inspected.metrics);
}
const input = [casebook.merge.route,casebook.named.route];
const t = performance.now();
const reroute = await inspectPostgisRoute(coldPair ? casebook.merge.route : casebook.named.route,false,mode);
assert.ok(["ok","data_unverified"].includes(reroute.result.status));
if (!national) assert.equal(reroute.result.points.length,0);
const recommendation = recommendRoutes(input,defaultPreferences);
const custom = recommendRoutes(input,{...defaultPreferences, extraMinutes:0});
const withNeutralEvidence = recommendRoutes(input,defaultPreferences,[]);
assert.deepEqual(recommendation,withNeutralEvidence);
metrics.push(reroute.metrics);
const available=metrics.map(({totalMs})=>totalMs).sort((a,b)=>a-b);
console.log(JSON.stringify({cases,metrics, batch: { sequenceAggregateMs:metrics.slice(0,2).reduce((a,b)=>a+b.totalMs,0),
  p50Ms:available[Math.ceil(available.length*.5)-1],p95Ms:available[Math.ceil(available.length*.95)-1]},
  reroute:{ elapsedMs:performance.now()-t,status:reroute.result.status, recommended:recommendation.preferredId === input[0].id ? "merge" : "named",
    strictTimePreference:custom.preferredId === input[0].id ? "merge" : "named"} }));
