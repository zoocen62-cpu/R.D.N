/* global self, caches */
const prefix = "rdn-offline-";
// Bump when the offline page or icon assets change.
const cacheName = prefix + "v2";
const offline = "/pwa/offline.html";
const assets = new Set([offline, "/pwa/icon-192.png", "/pwa/icon-512.png", "/pwa/icon-maskable.png", "/pwa/apple-touch-icon.png"]);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll([...assets].map((path) => new Request(path, { cache: "reload", credentials: "omit", redirect: "error" })))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
    .map((key) => caches.delete(key)))));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.search || request.headers.has("authorization")
    || request.headers.has("appkey") || request.headers.has("x-api-key")) return;
  if (request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(offline)) ?? Response.error();
    }));
  } else if (assets.has(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request)));
  }
});
