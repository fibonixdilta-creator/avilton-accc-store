/* Avilton ACCC v57 — smart offline cache.
   HTML: network-first (newest version always wins online), cache fallback
   offline. Assets (css/js/webp/png/woff2/json): cache-first, versioned
   cache name; old caches deleted on activation. Whop never intercepted. */
const CACHE="avilton-v57";
const CORE=["./", "books.html", "about.html", "404.html", "product.html", "100-screen-free-learning-activities-for-kids.html", "the-90-day-digital-skill-plan.html", "the-30-day-ecommerce-sales-plan.html", "from-practical-skill-to-side-business.html", "the-60-day-home-business-launch-plan.html", "styles-v57.css", "app-v57.js", "home-v57.webp", "products.json", "manifest.webmanifest", "icon-192.png", "icon-512.png", "product-100-screen-free-learning-activities-for-kids-v57.webp", "product-the-90-day-digital-skill-plan-v57.webp", "product-the-30-day-ecommerce-sales-plan-v57.webp", "product-from-practical-skill-to-side-business-v57.webp", "product-the-60-day-home-business-launch-plan-v57.webp"];
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));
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
        const cache=await caches.open(CACHE);
        cache.put(req,fresh.clone());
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
