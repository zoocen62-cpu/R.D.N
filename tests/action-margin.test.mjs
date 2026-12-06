import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,export{}", shortCircuit: true };
    if (context.parentURL?.endsWith(".ts") && specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const { parseCarRoute } = await import("../src/lib/server/route-comparison.ts");
const { responsiveStaticMap, staticMapPixels, staticRouteViewport } = await import("../src/lib/map-geometry.ts");
const { analyzeDrivingEvents, calculateActionMargin, initialActionMargin, pendingEvents } = await import("../src/lib/action-margin.ts");
const { matchGpsPosition, projectRoutePosition } = await import("../src/lib/route-position.ts");
const { analyzeDifficulty, compareDifficulty } = await import("../src/lib/driving-difficulty.ts");
const { recommendRoutes } = await import("../src/lib/route-recommendation.ts");
const { defaultPreferences } = await import("../src/lib/driver-preferences.ts");
const { decodeArea, locateHotspots } = await import("../src/lib/taas/hotspots.ts");
const { forecastGrid, forecastCycle } = await import("../src/lib/route-weather.ts");
const { readForecasts } = await import("../src/lib/server/route-forecast.ts");
const { trafficState } = await import("../src/lib/route-traffic.ts");
const { advanceDrive, claimDriveCue, completedPaths, nextDriveCue, remainingDrive } = await import("../src/lib/live-navigation.ts");
const { assessDeparture } = await import("../src/lib/route-departure.ts");
const { rerouteAllowance, reroutePolicy } = await import("../src/lib/reroute-policy.ts");
const { loadDistrictProduct, readHotspotPage, sampleDistrictPoints } = await import("../src/lib/server/accident-hotspots.ts");

const coord = (n) => [127 + n * 0.001, 37];

test("rectangular static maps fit both route endpoints and share the raster projection", () => {
  const path = [{ lat: 37.50, lon: 126.93 }, { lat: 37.59, lon: 127.03 }];
  for (const [width, height] of [[800, 400], [340, 600]]) {
    const size = responsiveStaticMap(width, height);
    assert.equal(Math.max(size.width, size.height), 512);
    assert.equal(size.width > size.height, width > height);
    const { center, zoom, clipped } = staticRouteViewport([path], size);
    assert.equal(clipped, false);
    for (const point of path) {
      const pixel = staticMapPixels(point, center, zoom, size);
      const square = staticMapPixels(point, center, zoom);
      assert.ok(Math.abs((square.x - 256) - (pixel.x - size.width / 2)) < 1e-8);
      assert.ok(Math.abs((square.y - 256) - (pixel.y - size.height / 2)) < 1e-8);
      assert.ok(pixel.x >= 16 && pixel.x <= size.width - 16);
      assert.ok(pixel.y >= 16 && pixel.y <= size.height - 16);
    }
  }
});
const point = (n, turnType, properties) => ({
  geometry: { type: "Point", coordinates: coord(n) }, properties: { turnType, ...properties },
});
const line = (from, to, properties, traffic) => ({
  geometry: { type: "LineString", coordinates: [coord(from), coord(to)], traffic },
  properties: { distance: 90, time: 9, ...properties },
});
const start = point(0, 200, { pointType: "S", totalDistance: 360, totalTime: 36 });
const parse = (...features) => parseCarRoute({ type: "FeatureCollection", features: [start, ...features] }, 3);

function driveFix(n, second, speed = 10, accuracy = 5) {
  const [lon, lat] = coord(n);
  return { lat, lon, timestamp: 100_000 + second * 1000, accuracy, heading: 90, speed };
}

test("automatic and manual reroutes have separate limits and a shared cooldown", () => {
  const stats = { auto: reroutePolicy.maxAutomatic, manual: 0, lastAt: 100_000 };
  assert.equal(rerouteAllowance("auto", stats, 200_000), "limited");
  assert.equal(rerouteAllowance("manual", stats, 100_000 + reroutePolicy.minimumIntervalMs - 1), "cooldown");
  assert.equal(rerouteAllowance("manual", stats, 100_000 + reroutePolicy.minimumIntervalMs), "allowed");
  assert.equal(rerouteAllowance("manual", { ...stats, manual: reroutePolicy.maxManual }, 200_000), "limited");
  assert.equal(rerouteAllowance("auto", { ...stats, auto: 0 }, 100_000), "cooldown");
});

test("departure requires a sustained moving series and dismisses weak fixes and gaps", () => {
  const route = parse(line(0, 12, { distance: 1080, time: 108 }));
  const fixes = [0, 3, 6, 9].map((second, index) =>
    ({ ...driveFix(3, second), lat: 37 + (.0005 + .0003 * index), heading: 0 }));
  let evidence = null;
  for (const fix of fixes.slice(0, -1)) {
    evidence = assessDeparture(route, fix, evidence, undefined);
    assert.equal(evidence.state, "checking");
  }
  assert.equal(assessDeparture(route, fixes.at(-1), evidence, undefined).state, "confirmed");
  assert.equal(assessDeparture(route, { ...fixes.at(-1), accuracy: 30 }, evidence, undefined).state, "uncertain");
  assert.equal(assessDeparture(route, { ...fixes.at(-1), speed: 0 }, evidence, undefined).state, "uncertain");
  assert.equal(assessDeparture(route, { ...fixes.at(-1), timestamp: 120_000 }, evidence, undefined).samples.length, 1);
  assert.equal(assessDeparture(route, { ...fixes.at(-1), lat: 37 }, evidence, undefined).state, "uncertain");
});

test("parallel roads and junction departures need correspondingly stronger GPS evidence", () => {
  const route = parse(line(0, 4, { distance: 360, time: 36 }), point(4, 12),
    line(4, 12, { distance: 720, time: 72 }));
  const passing = Array.from({ length: 19 }, (_, second) =>
    ({ ...driveFix(2 + .1 * second, second), lat: 37.0005, heading: null }));
  const replay = (fixes) => fixes.reduce((state, fix) => assessDeparture(route, fix, state, undefined), null);
  assert.notEqual(replay(passing).state, "confirmed");
  const afterJunction = Array.from({ length: 18 }, (_, second) =>
    ({ ...driveFix(4, second, 8), lat: 37.0008 + second * .000065, heading: 0 }));
  assert.notEqual(replay(afterJunction.slice(0, 10)).state, "confirmed");
  assert.equal(replay(afterJunction).state, "confirmed");
});

test("recorded GPS sequence holds position while stopped, rejects jumps and requires two arrival fixes", () => {
  const route = parse(line(0, 4, { distance: 360, time: 36 }), point(4, 201, { pointType: "E" }));
  const fixes = [driveFix(0, 0), driveFix(.5, 5), driveFix(.59, 6, 0), driveFix(4, 7), driveFix(4, 43, 2), driveFix(4, 45, 0)];
  let previous = null;
  const replay = fixes.map((fix) => {
    const result = advanceDrive(route, fix, previous, fix.timestamp);
    if (result.progress) previous = result.progress;
    return result.status;
  });
  assert.deepEqual(replay, ["tracking", "tracking", "tracking", "jump", "tracking", "arrived"]);
  const stopped = advanceDrive(route, fixes[2], advanceDrive(route, fixes[1], null, fixes[1].timestamp).progress, fixes[2].timestamp);
  assert.ok(Math.abs(stopped.progress.match.distanceMeters - 45) < .01);
  assert.ok(Math.abs(remainingDrive(route, stopped.progress.match.distanceMeters).seconds - 31.5) < .01);
  assert.equal(completedPaths(route, 45)[0].length, 2);
  assert.equal(advanceDrive(route, fixes[0], null, fixes[0].timestamp + 10_001).status, "stale");
  const poor = driveFix(1, 9, 12, 60);
  assert.equal(advanceDrive(route, poor, null, poor.timestamp).status, "weak");
});

test("valid unmatched GPS samples can establish direction before the first route match", () => {
  const route = parse(line(0, 4, { distance: 360 }), line(4, 0, { distance: 360 }));
  const first = { ...driveFix(1, 0), heading: null, speed: null };
  const next = { ...driveFix(1.25, 2), heading: null, speed: null };
  assert.equal(advanceDrive(route, first, null, first.timestamp).status, "unmatched");
  assert.equal(advanceDrive(route, next, null, next.timestamp).status, "unmatched");
  const result = advanceDrive(route, next, null, next.timestamp, first);
  assert.equal(result.status, "tracking");
  assert.ok(result.progress.match.distanceMeters < 360);
  assert.equal(advanceDrive(route, { ...next, accuracy: 31 }, null, next.timestamp, first).status, "weak");
});

test("speech stages advance once and verified unprotected left shares the general turn identity", () => {
  const route = parse(line(0, 2, { distance: 180, time: 18 }), point(2, 12),
    line(2, 4, { distance: 180, time: 18 }), point(4, 201));
  const prepare = driveFix(1, 0);
  const approach = driveFix(1.5, 4);
  const imminent = driveFix(1.85, 8);
  const cueAt = (fix, notices = []) => nextDriveCue(route, advanceDrive(route, fix, null, fix.timestamp).progress,
    fix.timestamp, undefined, notices);
  const normal = cueAt(prepare);
  assert.equal(normal.stage, "prepare");
  const history = new Map();
  assert.ok(claimDriveCue(history, normal, 100_000, 0));
  assert.ok(!claimDriveCue(history, normal, 110_000, 100_000));
  assert.equal(cueAt(approach).stage, "approach");
  assert.ok(!claimDriveCue(history, cueAt(approach), 104_000, 100_000));
  const notice = { kind: "unprotected_left", meters: route.points[1].distanceAlongRouteMeters, group: 0,
    source: "test fixture", linkId: "fixture", verification: "verified", direction: "route_forward" };
  assert.equal(cueAt(prepare, [{ ...notice, direction: "reverse" }]).emphasis, null);
  const ready = cueAt(imminent, [notice]);
  assert.equal(ready.emphasis, "unprotected_left");
  assert.equal(ready.id, normal.id);
  assert.ok(claimDriveCue(history, ready, 108_000, 100_000));
  assert.ok(!claimDriveCue(history, cueAt(approach), 120_000, 108_000));
});

test("KMA DFS projection and issuance account for the Korean date boundary", () => {
  assert.deepEqual(forecastGrid({ lat: 37.5665, lon: 126.978 }), { nx: 60, ny: 127 });
  assert.deepEqual(forecastGrid({ lat: 33.4996, lon: 126.5312 }), { nx: 53, ny: 38 });
  assert.deepEqual(forecastCycle(Date.parse("2026-12-04T15:05:00Z")), { base_date: "20261204", base_time: "2300" });
  assert.deepEqual(forecastCycle(Date.parse("2026-12-04T17:10:00Z")), { base_date: "20261204", base_time: "2300" });
  assert.deepEqual(forecastCycle(Date.parse("2026-12-04T17:15:00Z")), { base_date: "20261205", base_time: "0200" });
});

test("forecast preserves times, missing fields and the provider's rainfall band", () => {
  const row = { nx: 60, ny: 127, baseDate: "20261204", baseTime: "2300", fcstDate: "20261205", fcstTime: "0100" };
  const slots = readForecasts({ response: { body: { items: { item: [
    { ...row, category: "TMP", fcstValue: "-1" }, { ...row, category: "PTY", fcstValue: "2" },
    { ...row, category: "PCP", fcstValue: "1.0mm 미만" }, { ...row, nx: 61, category: "POP", fcstValue: "90" },
  ] } } } }, { nx: 60, ny: 127 });
  assert.deepEqual(slots, [{ issuedAt: "2026-12-04T14:00:00.000Z", validAt: "2026-12-04T16:00:00.000Z",
    temperature: -1, probability: null, precipitationType: "비·눈", precipitationAmount: "1.0mm 미만" }]);
});

test("fresh downstream congestion augments only a topology-verified merge", () => {
  const route = parse(line(0, 1, { facilityType: 0 }), point(1, 101),
    line(1, 2, { facilityType: 0 }, [[0, 1, 4, 5]]), point(2, 201));
  const now = Date.parse("2026-12-05T09:00:00Z");
  route.source.trafficSnapshot = { retrievedAt: new Date(now).toISOString(), observedAt: null };
  const sequence = route.points[1].sequence;
  const verified = { status: "ok", points: [{ sequence, nodeId: "n", approachLink: "a", exitLink: "b",
    adjacentArms: 3, nearbySigns: 1, verification: "verified" }] };
  const config = { ...initialActionMargin, requireVerifiedMerge: true, trafficEnabled: trafficState(route, now) === "recent" };
  const get = (options, proof) => analyzeDrivingEvents(route, options, proof).find((event) => event.kind === "merge_branch");
  const without = get(config);
  const strong = get(config, verified);
  const expired = get({ ...config, trafficEnabled: trafficState(route, now + 300_000) === "recent" }, verified);
  assert.equal(without.confirmedCongestedMerge, false);
  assert.equal(strong.confirmedCongestedMerge, true);
  assert.equal(expired.confirmedCongestedMerge, false);
  assert.equal(expired.complexMerge, true);
  assert.ok(calculateActionMargin(strong, 0, 0, config).requiredMeters
    > calculateActionMargin(expired, 0, 0, { ...config, trafficEnabled: false }).requiredMeters);
});

function square(x = 127, y = 37, width = .004) {
  return [[x, y], [x + width, y], [x + width, y + width], [x, y + width], [x, y]];
}

test("accident geometry handles crossings, holes, adjacency and overlapping types", () => {
  const area = decodeArea({ type: "Polygon", coordinates: [square(), square(127.001, 37.001, .002)] });
  const nearHole = [[{ lat: 37.002, lon: 127.00145 }, { lat: 37.002, lon: 127.00155 }]];
  const zones = [{ id: "a", product: "pedestrian", name: "a", area }];
  assert.equal(locateHotspots(nearHole, zones)[0].relation, "adjacent");
  const path = [[{ lat: 37.0005, lon: 126.999 }, { lat: 37.0005, lon: 127.006 }]];
  const overlay = decodeArea({ type: "MultiPolygon", coordinates: [[square(127.002, 37, .001)]] });
  const grouped = locateHotspots(path, [...zones, { id: "b", product: "schoolZone", name: "b", area: overlay }]);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].members.length, 2);
  assert.equal(grouped[0].relation, "intersects");
  assert.equal(decodeArea({ type: "Polygon", coordinates: [square().slice(0, 4)] }), null);
});

test("accident pages keep exact district codes and distinguish missing or incomplete data", async () => {
  const data = (page) => ({ totalCount: "2", pageNo: String(page), numOfRows: "1",
    items: { item: { afos_id: page, spot_nm: "fixture", geom_json: JSON.stringify({ type: "Polygon", coordinates: [square()] }) } } });
  const called = [];
  const request = async (_, input) => {
    called.push(input);
    return { observation: { status: "ok", serviceCode: "00" }, data: data(input.pageNo) };
  };
  const result = await loadDistrictProduct("36110", "pedestrian", "2023", request);
  assert.equal(result.status, "ok");
  assert.equal(result.zones.length, 2);
  assert.deepEqual(called.map(({ siDo, guGun, pageNo }) => [siDo, guGun, pageNo]), [["36", "110", 1], ["36", "110", 2]]);
  const repeated = await loadDistrictProduct("36110", "pedestrian", "2023", async () => request("", { pageNo: 1 }));
  assert.equal(repeated.status, "partial");
  const denied = await loadDistrictProduct("36110", "pedestrian", "2023", async () =>
    ({ observation: { status: "authentication_error", serviceCode: "20" } }));
  assert.equal(denied.status, "approval_required");
  assert.equal(readHotspotPage({ items: [{ lo_crd: 127, la_crd: 37 }] }, "pedestrian").invalid, 1);
  assert.equal(sampleDistrictPoints([[{ lat: 37, lon: 126 }, { lat: 37, lon: 128 }]]).length, 6);
});

function recommendationCandidate(id, seconds, turnType, traffic = []) {
  const route = parse(line(0, 1, { distance: 150, time: 10, facilityType: 0, roadType: 7 }, traffic), point(1, turnType),
    line(1, 2, { distance: 150, time: 10, facilityType: 0, roadType: 7 }), point(2, 201));
  return { ...route, id, summaries: [{ ...route.summaries[0], timeSeconds: seconds }] };
}

test("recommendation reranks real-shaped candidates within the allowed delay", () => {
  const fast = recommendationCandidate("fast", 300, 14);
  const easy = recommendationCandidate("easy", 400, 13);
  const choice = recommendRoutes([fast, easy], defaultPreferences);
  assert.equal(choice.preferredId, "easy");
  assert.deepEqual(choice.entries[0].labels, ["beginner", "turns"]);
  assert.ok(choice.entries[1].labels.includes("fast"));
  const strict = recommendRoutes([fast, easy], { ...defaultPreferences, extraMinutes: 0 });
  assert.equal(strict.preferredId, "fast");
  assert.equal(strict.entries[1].withinLimit, false);
  assert.ok(!strict.entries.some(({ labels }) => labels.includes("beginner")));
  assert.deepEqual(recommendRoutes([fast], defaultPreferences).entries[0].labels, []);
});

test("held-out unprotected-left and missing traffic do not improve a candidate's rank", () => {
  const fast = recommendationCandidate("fast", 300, 12, [[0, 1, 4, 5]]);
  const other = recommendationCandidate("other", 400, 12);
  const low = recommendRoutes([fast, other], { ...defaultPreferences, unprotected: "낮음" });
  const high = recommendRoutes([fast, other], { ...defaultPreferences, unprotected: "높음" });
  assert.deepEqual(low.entries.map(({ personalScore }) => personalScore), high.entries.map(({ personalScore }) => personalScore));
  assert.equal(high.entries.find(({ route }) => route.id === "other").difficulty.components.traffic.score, null);
  assert.ok(!high.shared.includes("traffic"));
  assert.ok(high.limits.some((message) => message.startsWith("일부 구간의 교통정보")));
  assert.ok(high.limits.some((message) => message.includes("이번 추천에 해당 설정을 반영하지 않았어요")));
  const noTraffic = recommendRoutes([other], defaultPreferences);
  assert.ok(noTraffic.limits.some((message) => message.startsWith("확인된 교통정보가 없어")));
  assert.ok(!high.entries.some(({ labels }) => labels.includes("beginner")));
});

test("unprotected-left preference changes burden only with matching cohort reviews", () => {
  const flagged = recommendationCandidate("flagged", 300, 12);
  const other = recommendationCandidate("other", 315, 12);
  const reviews = [{ routeId: flagged.id, reviewedKinds: ["unprotected_left"], events: [
    { kind: "unprotected_left", pointSequence: flagged.points[1].sequence, source: "fixture", verification: "verified", direction: "route_forward" },
  ] }, { routeId: other.id, reviewedKinds: ["unprotected_left"], events: [] }];
  const low = recommendRoutes([flagged, other], { ...defaultPreferences, unprotected: "낮음" }, reviews);
  const high = recommendRoutes([flagged, other], { ...defaultPreferences, unprotected: "높음" }, reviews);
  assert.equal(high.preferredId, other.id);
  assert.ok(high.entries.find(({ route }) => route.id === flagged.id).personalScore
    > low.entries.find(({ route }) => route.id === flagged.id).personalScore);
});

test("difficulty keeps missing traffic separate and compares a shared basis", () => {
  const full = parse(line(0, 1, { facilityType: 0 }, [[0, 1, 1, 35]]), point(1, 201));
  const missing = { ...full, id: "missing", segments: full.segments.map((segment) => ({ ...segment, traffic: [] })) };
  const compared = compareDifficulty([full, missing]);
  assert.equal(compared.get(full.id).components.traffic.score, 0);
  assert.equal(compared.get("missing").components.traffic.score, null);
  assert.equal(compared.get("missing").coverage, .95);
  assert.ok(!compared.get(full.id).shared.includes("traffic"));
  assert.equal(compared.get(full.id).comparativeScore, compared.get("missing").comparativeScore);
  const fullComparison = recommendRoutes([full, { ...full, id: "also-full" }], defaultPreferences);
  assert.ok(fullComparison.shared.includes("traffic"));
  assert.ok(!fullComparison.limits.some((message) => message.includes("혼잡도")));
});

test("difficulty attributes a short left turn once and gates reviewed evidence", () => {
  const route = parse(line(0, 1, { distance: 80, time: 8, facilityType: 5 }), point(1, 12),
    line(1, 2, { distance: 70, time: 7, facilityType: 5 }), point(2, 13), line(2, 3, { facilityType: 0 }), point(3, 201));
  const baseline = analyzeDifficulty(route);
  assert.equal(baseline.counts.closeTurns, 1);
  assert.equal(baseline.counts.left + baseline.counts.right, 2);
  assert.equal(["turn", "preparation", "intersection"].flatMap((key) => baseline.components[key].reasons).length, 2);
  const evidence = { routeId: route.id, reviewedKinds: ["unprotected_left"], events: [
    { kind: "unprotected_left", pointSequence: route.points[1].sequence, source: "fixture", verification: "verified", direction: "route_forward" },
  ] };
  const proofApplied = analyzeDifficulty(route, undefined, evidence);
  assert.ok(proofApplied.availableScore > baseline.availableScore);
  const uncertain = { ...evidence, events: evidence.events.map((event) => ({ ...event, verification: "uncertain" })) };
  assert.equal(analyzeDifficulty(route, undefined, uncertain).availableScore, baseline.availableScore);
  const cohort = compareDifficulty([route, { ...route, id: "other" }], undefined, [evidence]);
  assert.ok(cohort.get(route.id).pendingEvidence.includes("unprotected_left"));
});

test("verified congested entry owns the overlapping traffic burden", () => {
  const route = parse(line(0, 1, { facilityType: 0 }, [[0, 1, 4, 5], [0, 1, 4, 5]]), point(1, 101),
    line(1, 2, { facilityType: 0 }, [[0, 1, 1, 35]]), point(2, 201));
  const evidence = { routeId: route.id, reviewedKinds: ["congested_merge"], events: [
    { kind: "congested_merge", pointSequence: route.points[1].sequence, source: "fixture", verification: "verified", direction: "route_forward" },
  ] };
  const base = analyzeDifficulty(route);
  assert.equal(base.components.traffic.coverage, 1);
  assert.equal(base.components.traffic.score, 50);
  const withEvidence = analyzeDifficulty(route, undefined, evidence);
  assert.ok(withEvidence.components.merge.score > base.components.merge.score);
  assert.ok(withEvidence.components.traffic.score < base.components.traffic.score);
  assert.equal(withEvidence.components.traffic.coverage, 1);
});

test("GPS heading resolves overlap and previous fixes prevent a road jump", () => {
  const route = parse(line(0, 1), line(1, 0));
  const position = { lat: 37, lon: 127.0004 };
  const fix = { accuracy: 6, heading: 90, speed: 9, timestamp: 2000 };
  assert.equal(matchGpsPosition(position, route.segments, { ...fix, heading: null }).status, "uncertain");
  const outbound = matchGpsPosition(position, route.segments, fix);
  assert.equal(outbound.status, "verified");
  assert.ok(outbound.distanceMeters < 90);
  assert.equal(matchGpsPosition(position, route.segments, { ...fix, heading: 270, timestamp: 3000,
    previous: outbound }).status, "uncertain");
  assert.equal(matchGpsPosition(position, route.segments, { ...fix, accuracy: 45 }).status, "unconfirmed");
});

test("normalizes documented turns, distance, geometry estimates and traffic provenance", () => {
  const route = parse(line(0, 1, {}, [[0, 1, 4, 9], [0, 1, 8, 2], [1, 2, 4, 8]]),
    point(1, 12), line(1, 2, { distance: null }), point(2, 999));
  assert.equal(route.source.provider, "TMAP");
  assert.deepEqual(route.segments[0].vertexDistancesMeters, [0, 90]);
  assert.equal(route.segments[1].distanceBasis, "geometry_estimate");
  assert.equal(route.points[1].distanceAlongRouteMeters, 90);
  assert.equal(route.points[1].turn.maneuver, "left");
  assert.deepEqual(route.points[2].turn, { label: null, maneuver: null, verification: "unconfirmed" });
  assert.deepEqual(route.segments[0].traffic.map(({ verification }) => verification), ["documented", "unconfirmed"]);
});

test("emits close turns, junction estimates, merges and a single congestion entry", () => {
  const route = parse(line(0, 1, { facilityType: 5 }, [[0, 1, 3, 8]]),
    point(1, 12), line(1, 2, { facilityType: 5 }, [[0, 1, 4, 5]]),
    point(2, 13), line(2, 3), point(3, 101), line(3, 4), point(4, 201));
  const events = analyzeDrivingEvents(route);
  const kinds = events.map(({ kind }) => kind);
  for (const kind of ["turn", "consecutive_turns", "complex_intersection", "merge_branch", "congestion_entry"]) {
    assert.ok(kinds.includes(kind), kind);
  }
  assert.equal(kinds.filter((kind) => kind === "congestion_entry").length, 1);
  assert.ok(pendingEvents.every(({ verification }) => verification === "unconfirmed"));
  assert.ok(events.every(({ direction, source, fallback }) => direction === "route_forward" && source && fallback));
});

test("adapts to GPS speed and preserves preparation when stopped near a congested merge", () => {
  const traffic = [[0, 1, 4, 3]];
  const route = parse(line(0, 1, {}, traffic), point(1, 101), line(1, 2));
  const event = analyzeDrivingEvents(route).find(({ kind }) => kind === "merge_branch");
  const baseline = calculateActionMargin(event, 0, null);
  const stopped = calculateActionMargin(event, 0, 0);
  const moving = calculateActionMargin(event, 0, 20);
  assert.equal(stopped.remainingSeconds, null);
  assert.equal(stopped.requiredMeters, baseline.requiredMeters);
  assert.ok(moving.requiredMeters > stopped.requiredMeters);
  assert.ok(moving.remainingSeconds < baseline.remainingSeconds);
  assert.equal(calculateActionMargin(event, 91, 20), null);
});

test("leaves ambiguous GPS and disconnected guidance points unlocated", () => {
  const overlapping = parse(line(0, 1), line(1, 0), line(0, 1));
  assert.equal(projectRoutePosition({ lat: 37, lon: 127.0005 }, overlapping.segments, 30), null);
  const separated = parse(line(0, 1), point(1, 12), line(4, 5), point(5, 13));
  assert.equal(separated.points[1].distanceAlongRouteMeters, null);
  assert.equal(analyzeDrivingEvents(separated).some(({ kind }) => kind === "consecutive_turns"), false);
});
