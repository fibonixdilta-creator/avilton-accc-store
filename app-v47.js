"use strict";
const COVER_RE=/^book-[a-z0-9-]+-v(?:44|45)\.webp$/;
async function catalogue(){
  const r=await fetch("products.json",{credentials:"same-origin"});
  if(!r.ok)throw new Error("catalogue");
  const data=await r.json();
  return data.products.filter(p=>p&&COVER_RE.test(p.cover||"")&&/^https:\/\/whop\.com\/checkout\/plan_[A-Za-z0-9]+\/$/.test(p.checkout||"")&&p.price===22);
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function renderProduct(){
  const root=document.querySelector("[data-product]");
  if(!root||root.dataset.static==="1")return;
  const id=new URLSearchParams(location.search).get("id")||"";
  try{
    const p=(await catalogue()).find(x=>x.id===id);
    if(!p){root.innerHTML='<p class="desc">This book was not found. <a href="books">Choose from the collection</a>.</p>';return;}
    document.title=p.title+" — Avilton ACCC";
    root.innerHTML=`
      <div class="pcover"><img src="${esc(p.cover)}" alt="${esc(p.title)} — official cover" fetchpriority="high"></div>
      <div>
        <div class="eyebrow">◆ ${esc(p.category)} ◆</div>
        <h1 class="ptitle">${esc(p.title)}</h1>
        <div class="by">by Avilton ACCC</div>
        <div class="stars" aria-label="Five stars">★★★★★</div>
        <p class="meta">${esc(p.category)} • ${p.pages} Pages • ${esc(p.format)} • ${esc(p.language)}</p>
        <p class="desc">${esc(p.description)}</p>
        <p class="facts"><b>Category:</b> ${esc(p.category)}<br><b>Format:</b> ${esc(p.format)}<br><b>Pages:</b> ${p.pages}<br><b>Language:</b> ${esc(p.language)}<br><b>Delivery:</b> Instant access after payment — download from your unlocked library</p>
        <a class="buy-now" href="${esc(p.checkout)}" rel="noopener">◆ $22 BUY NOW ◆</a>
        <p class="tax">$22.00 USD, tax included. Secure checkout opens directly.</p>
      </div>`;
  }catch(e){
    root.innerHTML='<p class="desc">The book could not load. <a href="books">Back to the collection</a>.</p>';
  }
}
renderProduct();
if("serviceWorker" in navigator){
  addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
