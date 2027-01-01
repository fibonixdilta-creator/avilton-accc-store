/* Avilton ACCC v60 — smart offline cache.
   HTML: network-first (newest version always wins online), cache fallback
   offline. Assets (css/js/webp/png/woff2/json): cache-first, versioned
   cache name; old caches deleted on activation. Whop never intercepted. */
const CACHE="avilton-v60";
const CORE=["./", "books.html", "about.html", "404.html", "product.html", "100-screen-free-learning-activities-for-kids.html", "the-90-day-digital-skill-plan.html", "the-30-day-ecommerce-sales-plan.html", "from-practical-skill-to-side-business.html", "the-60-day-home-business-launch-plan.html", "styles-v60.css", "app-v60.js", "home-v60.webp", "gallery-v60.webp", "products.json", "manifest.webmanifest", "icon-192.png", "icon-512.png", "book-100-screen-free-learning-activities-for-kids-v44.webp", "book-the-90-day-digital-skill-plan-v44.webp", "book-the-30-day-ecommerce-sales-plan-v44.webp", "book-from-practical-skill-to-side-business-v44.webp", "book-the-60-day-home-business-launch-plan-v44.webp", "cormorant.woff2", "cormorant-italic.woff2", "montserrat.woff2"];
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(CORE.map(u=>c.add(u)))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch",e=>{
  const req=e.request;
  if(req.method!=="GET")return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  const isHTML=req.mode==="navigate"||(req.headers.get("accept")||"").includes("text/html");
  if(isHTML){
    e.respondWith((async()=>{
      try{
        const fresh=await fetch(req);
        if(fresh.ok){const cache=await caches.open(CACHE);await cache.put(req,fresh.clone());}
        return fresh;
      }catch(_){
        const cached=await caches.match(req,{ignoreSearch:true})||await caches.match(url.pathname+".html")||await caches.match(url.pathname.replace(/\/$/,"")+".html");
        return cached||caches.match("./");
      }
    })());
    return;
  }
  e.respondWith((async()=>{
    const cached=await caches.match(req);
    if(cached)return cached;
    const fresh=await fetch(req);
    if(fresh.ok){
      const cache=await caches.open(CACHE);
      cache.put(req,fresh.clone());
    }
    return fresh;
  })());
});
