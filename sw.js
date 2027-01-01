/* Avilton ACCC v62 — smart offline cache, lean precache.
   HTML/products.json: network-first, short timeout, cache fallback.
   Versioned assets: cache-first. Admin: never intercepted/cached.
   Whop: never intercepted. Old Avilton caches deleted on activation. */
const CACHE = "avilton-v62";
const CORE = ["./", "books.html", "about.html", "404.html", "product.html",
  "100-screen-free-learning-activities-for-kids.html",
  "the-90-day-digital-skill-plan.html",
  "the-30-day-ecommerce-sales-plan.html",
  "from-practical-skill-to-side-business.html",
  "the-60-day-home-business-launch-plan.html",
  "styles-home-v62.css", "styles-product-v62.css", "styles-page-v62.css",
  "app-v62.js", "product-v62.js", "home-v62-small.webp",
  "gallery-v62-small.webp", "products.json", "manifest.webmanifest",
  "icon-192.png", "icon-512.png",
  "book-100-screen-free-learning-activities-for-kids-v62.webp",
  "book-the-90-day-digital-skill-plan-v62.webp",
  "book-the-30-day-ecommerce-sales-plan-v62.webp",
  "book-from-practical-skill-to-side-business-v62.webp",
  "book-the-60-day-home-business-launch-plan-v62.webp",
  "cormorant.woff2", "cormorant-italic.woff2", "montserrat.woff2"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(CORE.map(u => c.add(u))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(k => k.startsWith("avilton-") && k !== CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
async function put(cache, req, res) {
  try { await cache.put(req, res); } catch (_) { /* quota: serve anyway */ }
}
async function networkFirst(req, timeoutMs) {
  const cache = await caches.open(CACHE);
  const cached = await caches.match(req, { ignoreSearch: true });
  const network = fetch(req).then(async fresh => {
    if (fresh.status === 200) await put(cache, req, fresh.clone());
    return fresh;
  });
  if (!cached) return network;
  let timer;
  const slow = new Promise(resolve => { timer = setTimeout(() => resolve(null), timeoutMs); });
  const winner = await Promise.race([network.catch(() => null), slow]);
  clearTimeout(timer);
  return winner || cached;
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
      try {
        return await networkFirst(req, 2500);
      } catch (_) {
        const cached = await caches.match(req, { ignoreSearch: true }) ||
          await caches.match(url.pathname + ".html") ||
          await caches.match(url.pathname.replace(/\/$/, "") + ".html");
        return cached || caches.match("./");
      }
    })());
    return;
  }
  if (url.pathname.endsWith("/products.json") ||
      url.pathname.endsWith("/manifest.webmanifest")) {
    e.respondWith(networkFirst(req, 2500).catch(() => caches.match(req)));
    return;
  }
  e.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) return cached;
    const fresh = await fetch(req);
    if (fresh.status === 200) {
      const cache = await caches.open(CACHE);
      await put(cache, req, fresh.clone());
    }
    return fresh;
  })());
});
