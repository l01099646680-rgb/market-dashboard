"use strict";

const scope = self.registration.scope;
const cachePrefix = "pwa-shell:" + scope + ":";
const cacheName = cachePrefix + "v8";
const entry = new URL("./", scope).href;
const index = new URL("index.html", scope).href;
const optionalFiles = new Map([
  ["manifest.webmanifest", "json"],
  ["market-quotes.json", "json"],
  ["icon-192.png", "image/png"],
  ["icon-512.png", "image/png"],
  ["icon-maskable-512.png", "image/png"],
  ["apple-touch-icon.png", "image/png"],
  ["favicon-32.png", "image/png"],
  // Kept for older tabs opened before the bundled shell was deployed.
  ["styles.css", "text/css"],
  ["app.js", "javascript"],
  ["pwa-install.css", "text/css"],
  ["pwa-install.js", "javascript"]
].map(([file, type]) => [new URL(file, scope).href, type]));

async function usable(response, type) {
  if (!response || !response.ok || response.redirected) return false;
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (type === "html") {
    return contentType.includes("text/html") &&
      (await response.clone().text()).includes('data-marketdesk-shell="');
  }
  return contentType.includes(type);
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const page = await fetch(entry, { cache: "reload" });
    // Don't activate the new worker until the complete, self-contained page is available.
    if (!(await usable(page, "html"))) throw new Error("Complete market desk shell not available");
    await cache.put(entry, page);
    // Missing icons or optional legacy files must never block the main page.
    await Promise.allSettled([...optionalFiles].map(async ([url, type]) => {
      const response = await fetch(url, { cache: "reload" });
      if (await usable(response, type)) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

// Only intercept this specific app's static shell, never market data requests.
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const path = url.origin + url.pathname;
  const key = path === entry || path === index ? entry : path;
  const type = key === entry && request.mode === "navigate" ? "html" : optionalFiles.get(key);
  if (!type) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName).catch(() => null);
    let response;
    try {
      response = await fetch(request, { cache: "no-cache" });
      if (await usable(response, type)) {
        if (cache) await cache.put(key, response.clone()).catch(() => {});
        return response;
      }
    } catch {
      // Use the last valid shell rather than a damaged or missing response.
    }
    const cached = cache && await cache.match(key).catch(() => null);
    return cached || response || Response.error();
  })());
});
