/* Kill-switch: remove every old cache, unregister, reload open pages once.
   No fetch handler: the network always serves the newest version. */
self.addEventListener("install",()=>{self.skipWaiting();});
self.addEventListener("activate",e=>{
  e.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.map(k=>caches.delete(k)));
    await self.registration.unregister();
    const clients=await self.clients.matchAll({type:"window"});
    clients.forEach(c=>{try{c.navigate(c.url);}catch(_){}});
  })());
});
