"use strict";
/* v54 smart cache: pages/assets precached for weak/no connection after
   first visit; HTML is network-first so a new version always wins online,
   cache is only the offline fallback. Old caches deleted on activation. */
if("serviceWorker" in navigator){
  addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
/* v54: old smooth transition system (pre-v52) restored by Younes's order:
   separate pages, prefetch on touch/hover/idle, gentle fade-out on tap,
   stage-in on arrival. No single-page system. */
/* Prefetch internal pages on touch/hover for instant, smooth transitions. */
const prefetched=new Set();
function prefetch(href){
  if(!href||prefetched.has(href))return;
  prefetched.add(href);
  const l=document.createElement("link");
  l.rel="prefetch";l.href=href;document.head.appendChild(l);
}
document.addEventListener("pointerover",e=>{
  const a=e.target.closest&&e.target.closest('a[href]');
  if(a&&a.origin===location.origin)prefetch(a.pathname);
},{passive:true});
document.addEventListener("touchstart",e=>{
  const a=e.target.closest&&e.target.closest('a[href]');
  if(a&&a.origin===location.origin)prefetch(a.pathname);
},{passive:true});
/* Dynamic product page (product.html?id=...) */
const COVER_RE=/^book-[a-z0-9-]+-v(?:44|45)\.webp$/;
function esc(s){return String(s).replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function renderDynamic(){
  const info=document.querySelector("[data-info]");
  if(!info||!location.pathname.endsWith("product.html"))return;
  const id=new URLSearchParams(location.search).get("id")||"";
  if(!id)return;
  try{
    const r=await fetch("products.json",{credentials:"same-origin"});
    const data=await r.json();
    const p=data.products.find(x=>x&&x.id===id&&COVER_RE.test(x.cover||"")&&/^https:\/\/whop\.com\/checkout\/plan_[A-Za-z0-9]+\/$/.test(x.checkout||"")&&x.price===22);
    if(!p)return;
    document.title=p.title+" \u2014 Avilton ACCC";
    const cover=document.querySelector("[data-cover]");
    if(cover){cover.src=p.cover;cover.alt=p.title+" \u2014 official cover";}
    const buy=document.querySelector("[data-buy]");
    if(buy){buy.href=p.checkout;buy.setAttribute("aria-label","Buy "+p.title+" for $22");}
    const long=p.title.length>34?" long":"";
    info.innerHTML=
      '<div class="eyebrow">\u25c6 '+esc(p.category)+' \u25c6</div>'+
      '<h1 class="ptitle'+long+'">'+esc(p.title)+'</h1><div class="by">by Avilton ACCC</div>'+
      '<div class="stars" aria-label="Five stars">\u2605\u2605\u2605\u2605\u2605</div>'+
      '<p class="meta">'+esc(p.category)+' \u2022 '+p.pages+' Pages \u2022 '+esc(p.format)+' \u2022 '+esc(p.language)+'</p>'+
      '<p class="desc">'+esc(p.description)+'</p>'+
      '<div class="facts"><span><b>Category:</b> '+esc(p.category)+'</span>'+
      '<span><b>Format:</b> '+esc(p.format)+' &nbsp;\u2022&nbsp; <b>Pages:</b> '+p.pages+'</span>'+
      '<span><b>Language:</b> '+esc(p.language)+'</span>'+
      '<span><b>Price:</b> $22.00 USD, tax included</span>'+
      '<span><b>Delivery:</b> Instant access after payment \u2014 download from your unlocked library</span></div>';
  }catch(e){/* static fallback stays */}
}
renderDynamic();

/* Buttons answer instantly: no artificial delay. Smoothness comes from
   cross-document view transitions + stage-in + SW precache/prefetch. */
/* Warm product pages while idle so taps answer instantly. */
addEventListener("load",()=>{
  const warm=()=>document.querySelectorAll('a[href]').forEach(a=>{if(a.origin===location.origin)prefetch(a.pathname);});
  if("requestIdleCallback" in window)requestIdleCallback(warm,{timeout:1200});else setTimeout(warm,400);
});
