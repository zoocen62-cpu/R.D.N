import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import manifest from "../src/app/manifest.ts";

test("manifest points to correctly sized installation icons and a standalone launch", () => {
  const config = manifest();
  assert.equal(config.name, "R.D.N");
  assert.equal(config.short_name, "R.D.N");
  assert.equal(config.display, "standalone");
  assert.equal(config.start_url, "/");
  assert.equal(config.scope, "/");
  assert.ok(config.icons.some(({ purpose }) => purpose === "maskable"));
  for (const { src, sizes } of config.icons) {
    const picture = readFileSync(new URL(`../public${src}`, import.meta.url));
    assert.equal(`${picture.readUInt32BE(16)}x${picture.readUInt32BE(20)}`, sizes);
  }
});

test("worker only installs public assets and serves an offline document without storing navigations", async () => {
  const events = new Map();
  const installed = [];
  const removed = [];
  const origin = "https://rdn.example";
  let offline = false;
  const cache = {
    addAll: async (assets) => installed.push(...assets),
    match: async (request) => new Response(typeof request === "string" ? request : "static"),
  };
  runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), {
    self: { location: { origin }, addEventListener: (name, handler) => events.set(name, handler) },
    caches: { open: async () => cache, keys: async () => ["rdn-offline-v1", "rdn-offline-v2", "other"],
      delete: async (key) => removed.push(key) },
    Request: class extends Request { constructor(path, options) { super(new URL(path, origin), options); } },
    URL, Response, fetch: async () => { if (offline) throw new Error("Connection unavailable"); return new Response("fresh page"); },
  });
  async function lifecycle(name) {
    let promise;
    events.get(name)({ waitUntil: (value) => { promise = value; } });
    await promise;
  }
  function handle(path, { method = "GET", mode = "cors", headers = {} } = {}) {
    let promise;
    events.get("fetch")({ request: { url: new URL(path, origin).href, method, mode, headers: new Headers(headers) },
      respondWith: (value) => { promise = value; } });
    return promise;
  }
  await lifecycle("install");
  await lifecycle("activate");
  assert.equal(installed.length, 5);
  assert.ok(installed.every((item) => item.credentials === "omit" && new URL(item.url).pathname.startsWith("/pwa/")));
  assert.deepEqual(removed, ["rdn-offline-v1"]);
  assert.equal(await (await handle("/", { mode: "navigate" })).text(), "fresh page");
  offline = true;
  assert.equal(await (await handle("/", { mode: "navigate" })).text(), "/pwa/offline.html");
  assert.equal(await (await handle("/pwa/icon-192.png")).text(), "static");
  assert.equal(handle("/api/tmap"), undefined);
  assert.equal(handle("/api/tmap", { method: "POST" }), undefined);
  assert.equal(handle("/api/route-conditions"), undefined);
  assert.equal(handle("https://apis.openapi.sk.com/tmap/vectorjs?appKey=test"), undefined);
  assert.equal(handle("/?lat=37&lon=127", { mode: "navigate" }), undefined);
  assert.equal(handle("/pwa/icon-192.png", { headers: { appKey: "test-fixture" } }), undefined);
});
