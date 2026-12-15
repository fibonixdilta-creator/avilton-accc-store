"use strict";
/* Avilton ACCC service worker v31.
   On activation it deletes EVERY old cache, claims clients immediately,
   and always fetches HTML/JS/CSS/JSON fresh from the network (cache only
   as offline fallback) so updates reach phones instantly. */
const CACHE = "avilton-v31";
const ASSETS = [
  "./", "./index.html", "./books.html", "./product.html", "./about.html", "./404.html",
  "./styles-v31.css", "./app-v31.js", "./config-v31.js", "./register-v31.js",
  "./products.json", "./hall-luxury-v15.webp",
  "./book-golden-codex.webp", "./book-nocturne-light.webp",
  "./book-verdant-principles.webp", "./book-modern-elegance.webp", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png",
  "./admin.html", "./admin.css", "./admin.js", "./engine.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;

  const fresh = event.request.mode === "navigate" || /\.(json|css|js|html)$/.test(url.pathname);
  if (fresh) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(async () =>
          (await caches.match(event.request, { ignoreSearch: true })) ||
          caches.match("./index.html"))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(
      (hit) => hit || fetch(event.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return res;
      })
    )
  );
});
