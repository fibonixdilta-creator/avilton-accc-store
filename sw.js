/* Avilton ACCC v79 — fresh HTML first, cache fallback. HTML matched EXACTLY (no ignoreSearch: product.html?id=a must never serve id=b).
   HTML: stale-while-revalidate — cached page served IMMEDIATELY
   (no 2.5s network wait that made home/product feel blocked),
   fresh copy fetched in background for next visit.
   Extensionless <-> .html keys unified so every route hits cache.
   Lean precache only; the rest caches at runtime. Whop/admin untouched. */
const CACHE = "avilton-v79";
const CORE = ["./", "index.html", "styles-home-v74.css", "app-v73.js",
  "home-v72.jpg", "icon-192.png", "manifest.webmanifest"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(CORE.map(u => c.add(u))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith("avilton-") && k !== CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
function htmlKeys(url) {
  const p = url.pathname;
  const keys = [p];
  if (p.endsWith("/")) keys.push(p + "index.html");
  else if (!p.endsWith(".html")) keys.push(p + ".html");
  else keys.push(p.replace(/\.html$/, ""));
  return keys;
}
async function put(req, res) {
  try { const c = await caches.open(CACHE); await c.put(req, res); } catch (_) {}
}
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("admin") || url.pathname.endsWith("engine.js")) return;
  const isHTML = req.mode === "navigate" ||
    (req.headers.get("accept") || "").includes("text/html");
  if (isHTML) {
    e.respondWith((async () => {
      let cached = null;
      for (const k of htmlKeys(url)) {
        cached = await caches.match(k);
        if (cached) break;
      }
      const network = fetch(req).then(async fresh => {
        if (fresh.status === 200) await put(req, fresh.clone());
        return fresh;
      }).catch(() => null);
      // v76: fresh HTML wins (stale HTML hid new pay buttons); cache is
      // only a fast fallback if network takes over 700ms or fails.
      const fresh = await Promise.race([
        network,
        new Promise(r => setTimeout(() => r(null), 700))
      ]);
      if (fresh) return fresh;
      if (cached) { e.waitUntil(network); return cached; }
      const late = await network;
      return late || (await caches.match("./")) || Response.error();
    })());
    return;
  }
  e.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) {
      if (url.pathname.endsWith("products.json") || /\.(?:css|js)$/.test(url.pathname)) {
        e.waitUntil(fetch(req).then(async f => {
          if (f.status === 200) await put(req, f.clone());
        }).catch(() => {}));
      }
      return cached;
    }
    const fresh = await fetch(req);
    if (fresh.status === 200) await put(req, fresh.clone());
    return fresh;
  })());
});
