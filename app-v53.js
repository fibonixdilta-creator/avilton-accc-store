"use strict";
/* Kill every old service worker + cache so no visitor stays on an old version. */
if("serviceWorker" in navigator){
  navigator.serviceWorker.getRegistrations().then(rs=>rs.forEach(r=>r.unregister())).catch(()=>{});
}
if(window.caches){
  caches.keys().then(ks=>ks.forEach(k=>caches.delete(k))).catch(()=>{});
}
/* v53: old smooth transition system (pre-v52) restored by Younes's order:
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

/* Smooth moving transition between store, product page and back. */
document.addEventListener("click",e=>{
  const a=e.target.closest&&e.target.closest('a[href]');
  if(!a||a.origin!==location.origin||a.target==="_blank")return;
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const href=a.href;
  if(href===location.href)return;
  e.preventDefault();
  document.body.classList.add("leaving");
  setTimeout(()=>{location.href=href;},150);
});
/* Warm product pages while idle so taps answer instantly. */
addEventListener("load",()=>{
  const warm=()=>document.querySelectorAll('a[href]').forEach(a=>{if(a.origin===location.origin)prefetch(a.pathname);});
  if("requestIdleCallback" in window)requestIdleCallback(warm,{timeout:1200});else setTimeout(warm,400);
});
