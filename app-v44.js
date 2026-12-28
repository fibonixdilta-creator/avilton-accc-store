"use strict";
/* Avilton ACCC — full working store. No eval/innerHTML; catalogue validated;
   direct purchase only; card checkout goes to each book's Whop checkout (links in config). */
const CONFIG = (typeof window !== "undefined" && window.AVILTON_CONFIG) || {};
const CART_KEY = "avilton-cart-v2";
const THEMES = new Set(["gold","bordeaux","navy","emerald","sage"]);
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

let catalogue = new Map();
let cart = new Map(); // id -> qty
let activeCategory = "All";
let searchTerm = "";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
if(!Element.prototype.replaceChildren){
  Element.prototype.replaceChildren=function(...nodes){
    while(this.firstChild) this.removeChild(this.firstChild);
    for(const n of nodes) this.append(n);
  };
}
const money = (v) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(v);
function el(tag, cls, text){ const n=document.createElement(tag);
  if(cls) n.className=cls; if(text!==undefined) n.textContent=text; return n; }
let toastTimer = null;
function toast(msg){ const t=$("[data-toast]"); if(!t) return;
  t.textContent=msg; t.hidden=false; clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{t.hidden=true;},2600); }

/* ---------- smooth luxury transitions (short, never blocking) ---------- */
const REDUCED_MOTION = typeof matchMedia==="function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const AV_ENTER_CLASSES=["av-enter","av-enter-book","av-enter-panel","av-enter-cart"];
function smoothShow(node,variant){
  if(!node) return;
  clearTimeout(node._avHideTimer);
  node.hidden=false;
  if(REDUCED_MOTION) return;
  const cls=AV_ENTER_CLASSES.includes("av-enter-"+variant)
    ? "av-enter-"+variant : "av-enter";
  node.classList.remove("av-leaving",...AV_ENTER_CLASSES);
  void node.offsetWidth; /* restart the entrance animation */
  node.classList.add(cls);
  setTimeout(()=>node.classList.remove(cls),650);
}
/* Cross-page navigation: fade/slide the current page out, then go.
   Same-origin page changes also use the View Transitions API via CSS
   (@view-transition) where the browser supports it. External checkout
   links are never intercepted. */
let avNavigating=false;
function navigateWithTransition(url){
  if(avNavigating) return;
  if(REDUCED_MOTION){ window.location.href=url; return; }
  avNavigating=true;
  document.body.classList.add("av-page-leaving");
  setTimeout(()=>{ window.location.href=url; },190);
}
function smoothHide(node){
  if(!node||node.hidden) return;
  if(REDUCED_MOTION){ node.hidden=true; return; }
  node.classList.remove("av-enter");
  node.classList.add("av-leaving");
  clearTimeout(node._avHideTimer);
  node._avHideTimer=setTimeout(()=>{
    node.hidden=true; node.classList.remove("av-leaving");
  },190);
}

/* ---------- history: phone/browser Back returns home first ----------
   Opening the book page, a panel or the cart pushes one history state.
   Back (popstate) closes the overlay and shows the home page; only a
   second Back from home leaves the site. Closing with a button goes
   through history.back() too, so the stack never desynchronises. */
let overlayPushed = false;
function pushOverlay(kind){
  if(overlayPushed) return;
  try{ history.pushState({aviltonOverlay:kind},""); overlayPushed=true; }catch{}
}
function closeAllOverlays(){
  closeCart(); closeProduct(); closePanels();
}
function requestCloseOverlays(){
  if(overlayPushed) history.back();
  else closeAllOverlays();
}
window.addEventListener("popstate",(event)=>{
  if(overlayPushed){
    overlayPushed=false;
    closeAllOverlays();
    window.scrollTo({top:0});
    return;
  }
  /* Standalone product.html: the trapped first Back lands on our home
     entry, so show the home page instead of leaving the site. */
  if(event.state && event.state.aviltonHome){
    navigateWithTransition("index.html");
  }
});
function initHistory(){
  if(document.body.dataset.page==="product"){
    /* Trap one Back: home entry underneath, product entry on top. */
    if(!(history.state && history.state.aviltonProduct)){
      try{
        history.replaceState({aviltonHome:true},"");
        history.pushState({aviltonProduct:true},"");
      }catch{}
    }
  } else if(history.state && history.state.aviltonOverlay){
    /* Reloaded while an overlay state was on top: start clean at home. */
    try{ history.replaceState({aviltonHome:true},""); }catch{}
  }
}

/* ---------- catalogue ---------- */
function clean(v,max){ if(typeof v!=="string") return null;
  const t=v.trim(); return t && t.length<=max ? t : null; }
function validateProduct(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)) return null;
  const id=clean(raw.id,64), title=clean(raw.title,120), author=clean(raw.author,80),
    description=clean(raw.description,600), format=clean(raw.format,40),
    language=clean(raw.language,40), category=clean(raw.category,60)||"Digital Book";
  if(!id||!ID_PATTERN.test(id)||!title||!author||!description||!format||!language) return null;
  if(typeof raw.price!=="number"||!Number.isFinite(raw.price)||raw.price<=0||raw.price>10000) return null;
  if(!Number.isInteger(raw.pages)||raw.pages<=0||raw.pages>100000) return null;
  return Object.freeze({id,title,author,category,description,format,language,
    theme:THEMES.has(raw.theme)?raw.theme:"emerald",pages:raw.pages,
    price:Math.round(raw.price*100)/100,sample:raw.sample===true,
    cover:/^book-[a-z0-9-]+-v(?:32|42|44)\.webp$/.test(raw.cover||"")?raw.cover:null});
}
const FALLBACK_PRODUCTS=[{"author": "Avilton ACCC", "category": "Children & Parenting", "cover": "book-100-screen-free-learning-activities-for-kids-v44.webp", "description": "A Practical Activity Book for Parents of Children Ages 4–7. One hundred numbered screen-free activities for letters, numbers, focus, drawing, simple science, movement and structured play, with tools, setup, safety and easier or harder variations.", "format": "PDF", "id": "100-screen-free-learning-activities-for-kids", "language": "English", "pages": 40, "price": 22, "sample": false, "theme": "emerald", "title": "100 Screen-Free Learning Activities for Kids"}, {"author": "Avilton ACCC", "category": "Digital Skills", "cover": "book-the-90-day-digital-skill-plan-v44.webp", "description": "How to Learn One Valuable Skill, Build a Portfolio, and Get Your First Client. A practical 90-day plan to choose one skill, set up the tools, complete training projects, build a portfolio, write an offer and work toward your first client.", "format": "PDF", "id": "the-90-day-digital-skill-plan", "language": "English", "pages": 40, "price": 22, "sample": false, "theme": "emerald", "title": "The 90-Day Digital Skill Plan"}, {"author": "Avilton ACCC", "category": "Ecommerce", "cover": "book-the-30-day-ecommerce-sales-plan-v44.webp", "description": "How to Improve Your Store, Recover Lost Customers, and Increase Orders. A step-by-step 30-day plan for product pages, photography, descriptions, checkout, shipping, abandoned carts, customer messages and measuring profit.", "format": "PDF", "id": "the-30-day-ecommerce-sales-plan", "language": "English", "pages": 40, "price": 22, "sample": false, "theme": "emerald", "title": "The 30-Day Ecommerce Sales Plan"}, {"author": "Avilton ACCC", "category": "Practical Business", "cover": "book-from-practical-skill-to-side-business-v44.webp", "description": "A 90-Day Plan to Turn Your Skill Into a Paid Service and Get Your First 10 Clients. Test demand, prepare safe tools and workspace, price the service, reach local clients, deliver quality work and build repeat business.", "format": "PDF", "id": "from-practical-skill-to-side-business", "language": "English", "pages": 40, "price": 22, "sample": false, "theme": "emerald", "title": "From Practical Skill to Side Business"}, {"author": "Avilton ACCC", "category": "Home Business", "cover": "book-the-60-day-home-business-launch-plan-v44.webp", "description": "How to Choose an Idea, Create an Offer, Price It, and Get Your First Customers. A practical 60-day system to test an idea, create a product or service, prepare tools, price with local costs, sell, package, follow up and measure results.", "format": "PDF", "id": "the-60-day-home-business-launch-plan", "language": "English", "pages": 40, "price": 22, "sample": false, "theme": "emerald", "title": "The 60-Day Home Business Launch Plan"}];
async function loadCatalogue(){
  let data=null;
  try{
    const r = await fetch("products.json",{credentials:"same-origin",cache:"no-store"});
    if(r.ok) data = await r.json();
  }catch{ /* embedded fallback below: books must always show */ }
  if(!data||!Array.isArray(data.products)||!data.products.length)
    data={products:FALLBACK_PRODUCTS};
  const map = new Map();
  for(const raw of data.products.slice(0,200)){
    const p = validateProduct(raw);
    if(p && !map.has(p.id)) map.set(p.id,p);
  }
  if(!map.size) throw new Error("catalogue");
  catalogue = map;
}

/* ---------- cart ---------- */
function loadCart(){
  cart = new Map();
  try{
    const parsed = JSON.parse(localStorage.getItem(CART_KEY)||"[]");
    if(Array.isArray(parsed)) for(const [id,qty] of parsed){
      if(typeof id==="string"&&ID_PATTERN.test(id)&&catalogue.has(id)
        &&Number.isInteger(qty)&&qty>0&&qty<=99) cart.set(id,qty);
    }
  }catch{ /* fresh cart */ }
}
function saveCart(){ try{ localStorage.setItem(CART_KEY,JSON.stringify([...cart])); }catch{} }
const cartCount = () => [...cart.values()].reduce((a,b)=>a+b,0);
const cartTotal = () => [...cart].reduce((s,[id,q])=>s+(catalogue.get(id)?.price??0)*q,0);
function setQty(id,qty){
  if(!catalogue.has(id)) return;
  if(qty<=0) cart.delete(id); else cart.set(id,Math.min(qty,99));
  saveCart(); renderCart();
}
function addToCart(id,open=true){
  if(!catalogue.has(id)) return;
  setQty(id,(cart.get(id)||0)+1);
  toast(catalogue.get(id).title+" added to cart");
  if(open) openCart();
}

/* ---------- checkout: Whop card payment ----------
   Each book links directly to its own Whop checkout, so the card
   fields show immediately on Whop's secure hosted checkout. */
const WHOP_LINKS = (CONFIG && CONFIG.whopLinks) || {};
function whopUrl(p){
  const raw = WHOP_LINKS[p.id];
  if(typeof raw!=="string") return null;
  try{
    const url=new URL(raw);
    return url.protocol==="https:" && url.hostname==="whop.com" &&
      /^\/checkout\/plan_[A-Za-z0-9]+\/?$/.test(url.pathname) ? url.href : null;
  }catch{ return null; }
}
function payByCardLink(p,cls,label){
  const a=el("a",cls,label||("◆  Pay by Card  ◆"));
  const url=whopUrl(p);
  if(url){ a.href=url; a.target="_blank"; a.rel="noopener noreferrer"; }
  else { a.href="#"; a.setAttribute("aria-disabled","true");
    a.addEventListener("click",(e)=>{ e.preventDefault();
      toast("Card payment is being prepared — please try again shortly"); }); }
  a.setAttribute("data-pay-by-card",p.id);
  a.setAttribute("aria-label","Pay by card for "+p.title+" — secure checkout by Whop");
  a.addEventListener("click",()=>{ if(url)
    toast("Opening secure payment — after payment, get your book by email or download it from your unlocked library"); });
  return a;
}
/* Google Pay via the same Whop checkout (Whop shows Google Pay there). */
function googlePayLink(p,cls){
  const a=el("a",cls);
  const g=el("span","gpay-g","G");
  a.append(g,document.createTextNode(" Pay"));
  const url=whopUrl(p);
  if(url){ a.href=url; a.target="_blank"; a.rel="noopener noreferrer"; }
  else { a.href="#"; a.setAttribute("aria-disabled","true");
    a.addEventListener("click",(e)=>{ e.preventDefault();
      toast("Google Pay is being prepared — please try again shortly"); }); }
  a.setAttribute("data-google-pay",p.id);
  a.setAttribute("aria-label","Pay with Google Pay for "+p.title+" — secure checkout by Whop");
  a.addEventListener("click",()=>{ if(url)
    toast("Opening Google Pay — after payment, get your book by email or download it from your unlocked library"); });
  return a;
}

/* ---------- rendering ---------- */
function coverNode(p){
  const img=document.createElement("img");
  img.className="cover-img"; img.src=p.cover||"hall-luxury-v15.webp"; img.alt=p.title+" — 3D hardcover";
  img.loading="eager"; img.decoding="async"; img.fetchPriority="high";
  return img;
}
function productCard(p){
  const card = el("article","card");
  const coverBtn = el("button","card-cover-link");
  coverBtn.type="button"; coverBtn.setAttribute("aria-label","View "+p.title);
  coverBtn.append(coverNode(p));
  coverBtn.addEventListener("click",()=>openProduct(p.id));
  card.append(coverBtn);
  card.append(el("h3","card-title",p.title));
  card.append(el("p","card-meta",p.category+" · "+p.pages+" Pages · "+p.format));
  card.append(el("p","card-desc",p.description));
  card.append(el("p","card-price",money(p.price)));
  const actions = el("div","card-actions");
  const download = el("button","btn btn-primary","Download Now"); download.type="button";
  download.addEventListener("click",()=>openProduct(p.id));
  actions.append(download); card.append(actions);
  return card;
}
function visibleProducts(){
  const term = searchTerm.trim().toLowerCase();
  return [...catalogue.values()].filter(p =>
    (activeCategory==="All"||p.category===activeCategory) &&
    (!term || (p.title+" "+p.category+" "+p.author+" "+p.description)
      .toLowerCase().includes(term)));
}
function renderBooks(){
  const grid = $("[data-product-grid]"); if(!grid) return;
  const list = visibleProducts();
  grid.replaceChildren(...list.map(productCard));
  const none = $("[data-no-results]"); if(none) none.hidden = list.length>0;
  const status = $("[data-status]");
  if(status) status.textContent = list.length
    ? list.length+" book"+(list.length===1?"":"s")+
      (activeCategory==="All"?"":" in "+activeCategory)
    : "";
}

/* ---------- featured stage cards (reference layout) ---------- */
function renderFeatured(){
  const box=$("[data-featured]"); if(!box) return;
  box.replaceChildren(...[ ...catalogue.values()].slice(0,5).map((p,i)=>{
    const card=el("article","stage-card");
    card.style.setProperty("--av-i",String(i));
    card.append(coverNode(p));
    card.append(el("h3","",p.title));
    card.append(el("p","stage-meta",p.category+" • "+p.pages+" Pages"));
    card.append(el("p","stage-price",money(p.price)));
    const btn=el("button","btn-download","Download Now"); btn.type="button";
    btn.setAttribute("aria-label","Download "+p.title);
    btn.addEventListener("click",()=>openProduct(p.id));
    card.append(btn);
    card.addEventListener("click",(e)=>{ if(e.target!==btn) openProduct(p.id); });
    card.title="View "+p.title;
    return card;
  }));
}
function renderChips(){
  const box = $("[data-category-chips]"); if(!box) return;
  const cats = ["All",...new Set([...catalogue.values()].map(p=>p.category))];
  box.replaceChildren(...cats.map(cat=>{
    const chip = el("button","chip",cat); chip.type="button";
    chip.setAttribute("aria-pressed",String(cat===activeCategory));
    chip.addEventListener("click",()=>{ activeCategory=cat; renderChips(); renderBooks(); });
    return chip;
  }));
}
function renderCart(){
  const count = $("[data-cart-count]"); if(count) count.textContent=String(cartCount());
  const box=$("[data-cart-items]"), empty=$("[data-cart-empty]"),
        total=$("[data-cart-total]"), note=$("[data-checkout-note]");
  if(!box) return;
  const rows=[...cart].map(([id,qty])=>{
    const p=catalogue.get(id); const row=el("div","cart-item");
    const th=document.createElement("img"); th.className="cart-thumb"; th.src=p.cover||"hall-luxury-v15.webp"; th.alt=""; row.append(th);
    const info=el("div");
    info.append(el("p","cart-item-title",p.title));
    info.append(el("p","cart-item-price",money(p.price)+" × "+qty+" = "+money(p.price*qty)));
    const qtyBox=el("div","qty");
    const minus=el("button","","−"); minus.type="button";
    minus.setAttribute("aria-label","Decrease quantity of "+p.title);
    minus.addEventListener("click",()=>setQty(id,qty-1));
    const out=el("output","",String(qty));
    const plus=el("button","","+"); plus.type="button";
    plus.setAttribute("aria-label","Increase quantity of "+p.title);
    plus.addEventListener("click",()=>setQty(id,qty+1));
    qtyBox.append(minus,out,plus); info.append(qtyBox);
    const payRow=el("div","cart-pay-row");
    payRow.append(payByCardLink(p,"btn btn-buy cart-pay-card","Pay by Card"),
      googlePayLink(p,"btn btn-gpay cart-pay-card"));
    info.append(payRow);
    const remove=el("button","remove-button","Remove"); remove.type="button";
    remove.setAttribute("aria-label","Remove "+p.title+" from cart");
    remove.addEventListener("click",()=>{ setQty(id,0); toast(p.title+" removed"); });
    row.append(info,remove); return row;
  });
  box.replaceChildren(...rows);
  if(empty) empty.hidden = cart.size>0;
  if(total) total.textContent = money(cartTotal());
  if(note && cart.size) note.textContent =
    "Pay securely by card or Google Pay with the buttons on each book. " +
    "After payment, choose: receive your book by email or download it from your unlocked library.";
  if(note && !cart.size) note.textContent="";
}

/* ---------- product modal / page ---------- */
function detailNode(p){
  const wrap=el("div","detail leather-page");
  /* Elegant back button (closes the full-screen page / returns home) */
  const back=el("button","leather-back","←  Back to the Salon"); back.type="button";
  back.setAttribute("aria-label","Back to the salon");
  back.addEventListener("click",()=>{
    if($("[data-product-modal]")) requestCloseOverlays();
    else history.back(); /* trapped Back lands on the home page */
  });
  wrap.append(back);

  /* ---- Book cover only (promo gallery removed by Younes) ---- */
  const coverWrap=el("div","book-cover-only");
  const coverFrame=el("div","book-cover-frame");
  const coverImg=document.createElement("img");
  coverImg.className="book-cover-main";
  coverImg.src=p.cover||"hall-luxury-v15.webp";
  coverImg.alt=p.title+" — book cover";
  coverImg.loading="eager"; coverImg.decoding="async"; coverImg.fetchPriority="high";
  coverFrame.append(coverImg);
  coverWrap.append(coverFrame);

  /* ---- Book information ---- */
  const info=el("div","leather-info");
  info.append(el("p","leather-eyebrow","◆  "+p.category+"  ◆"));
  const h=el("h2","detail-title",p.title); h.id="modal-title"; info.append(h);
  info.append(el("p","leather-author","by "+p.author));
  const stars=el("p","stars","★★★★★"); stars.setAttribute("aria-label","Rated five stars");
  info.append(stars);
  info.append(el("p","leather-meta",
    p.category+"  •  "+p.pages+" Pages  •  "+p.format+"  •  "+p.language));
  info.append(el("p","detail-desc",p.description));
  const facts=el("ul","detail-facts");
  for(const [k,v] of [["Category",p.category],["Format",p.format],
      ["Pages",String(p.pages)],["Language",p.language],
      ["Delivery","Email delivery or unlocked library download"]]){
    const li=el("li"); li.append(el("strong","",k+": "),document.createTextNode(v));
    facts.append(li);
  }
  info.append(facts);
  info.append(el("p","detail-price",money(p.price)));
  const actions=el("div","detail-actions");
  actions.append(payByCardLink(p,"btn btn-buy leather-buy"),
    googlePayLink(p,"btn btn-gpay leather-gpay"));
  info.append(actions);
  info.append(el("p","leather-note",
    "Secure payment by Whop · Card & Google Pay · Email or library download"));
  wrap.append(coverWrap,info); return wrap;
}
function openProduct(id){
  fitPcStage();
  const p=catalogue.get(id); if(!p) return;
  const modal=$("[data-product-modal]"), detail=$("[data-product-detail]");
  if(modal&&detail){
    detail.replaceChildren(detailNode(p));
    smoothShow(modal,"book");
    pushOverlay("book");
    smoothShow($("[data-product-overlay]"));
    document.body.style.overflow="hidden";
    detail.querySelector(".leather-back")?.focus({preventScroll:true});
  } else {
    navigateWithTransition("product.html?id="+encodeURIComponent(id));
  }
}
function closeProduct(){
  smoothHide($("[data-product-modal]"));
  smoothHide($("[data-product-overlay]"));
  document.body.style.overflow="";
}
function renderProductPage(){
  fitPcStage();
  const detail=$("[data-product-detail]"); if(!detail) return;
  const id=new URLSearchParams(window.location.search).get("id")||"";
  const p=ID_PATTERN.test(id)?catalogue.get(id):undefined;
  const status=$("[data-status]");
  if(!p){ if(status){ status.textContent="This book was not found. ";
    const back=document.createElement("a"); back.href="books.html";
    back.textContent="← Choose from the collection"; status.append(back); } }
  else{
    document.title=p.title+" — Avilton ACCC";
    if(status) status.textContent="";
    detail.hidden=false; detail.replaceChildren(detailNode(p));
  }
  const related=$("[data-related-grid]");
  if(related) related.replaceChildren(
    ...[...catalogue.values()].filter(x=>!p||x.id!==p.id).map(productCard));
}

/* ---------- drawers & navigation ---------- */
function openCart(){
  const d=$("[data-cart-drawer]"),o=$("[data-cart-overlay]");
  if(!d||!o) return;
  smoothShow(o); smoothShow(d,"cart"); document.body.style.overflow="hidden";
  pushOverlay("cart");
  renderCart();
  $("[data-close-cart]")?.focus();
}
function closeCart(){
  smoothHide($("[data-cart-drawer]"));
  smoothHide($("[data-cart-overlay]"));
  document.body.style.overflow="";
}
function closePanels(){
  for(const s of ["[data-books-panel]","[data-about-panel]","[data-info-panel]"])
    smoothHide($(s));
}
/* ---------- customer info: Contact / FAQ / Refund / Privacy / Terms ---------- */
const INFO = {
  how:{eyebrow:"Store Guide",title:"How to Buy",body:[
    "1 — Choose your book on the home page and tap Download Now to open it.",
    "2 — Tap the green Pay by Card button, or Google Pay, and complete the secure Whop checkout.",
    "3 — After payment, choose either option: receive your book by email, or open your unlocked library and download it from the site."]},
  delivery:{eyebrow:"Store Guide",title:"Delivery",body:[
    "Delivery is digital. After payment confirmation, you have two options: receive your PDF by email, or open your unlocked library on the site and download it there.",
    "Read it on your phone, tablet, computer or e-reader, anywhere in the world.",
    "Nothing arrived? Check your spam folder, then contact us and we will resend it right away."]},
  help:{eyebrow:"Store Guide",title:"Help",mail:true,body:[
    "Lost in the store? Home shows the books and Books lists the whole collection.",
    "For anything else — payment, delivery or your order — write to us and a real person will answer within 24 hours on working days."]},
  contact:{eyebrow:"We Reply Personally",title:"Contact",mail:true,body:[
    "Questions about a book, your order, or delivery? Write to us — a real person from Avilton ACCC will answer.",
    "We reply within 24 hours on working days. Please include the email you used at checkout so we can find your order quickly."]},
  faq:{eyebrow:"Good To Know",title:"FAQ",body:[
    "How do I receive my book? After payment is confirmed, choose email delivery or download from your unlocked library on the site.",
    "Which formats? Every book comes as PDF, readable on phone, tablet, computer and e-readers.",
    "How do I pay? Securely by card or Google Pay through Whop, in US dollars ($). You never share card details with us.",
    "I paid but nothing arrived — check your spam folder first, then contact us and we will resend your book right away."]},
  refund:{eyebrow:"Clear And Fair",title:"Refund Policy",body:[
    "If your book was not delivered, or the file is faulty and we cannot fix or replace it, you receive a full refund.",
    "Contact us within 14 days of purchase with your checkout email and we will put it right — replacement first, refund if that fails.",
    "Because these are digital books delivered instantly, change-of-mind refunds are not available once the book has been delivered and accessed, except where the law requires otherwise."]},
  privacy:{eyebrow:"Your Data, Respected",title:"Privacy",body:[
    "We only use your email and order details to deliver your books and answer your messages. Nothing more.",
    "Payments are processed by Whop; we never see or store your card details. We never sell your personal data.",
    "Want your details deleted? Email us and we will remove them, keeping only what tax law obliges us to retain."]},
  terms:{eyebrow:"The Fine Print, Briefly",title:"Terms",body:[
    "Avilton ACCC sells digital books (PDF). After payment confirmation, delivery is by email or unlocked library download. Prices are shown in US dollars ($).",
    "Each purchase is a personal licence for your own reading. Please do not copy, share, resell or redistribute the files.",
    "By completing checkout you agree to these terms and to instant digital delivery. If anything goes wrong with delivery, our Refund Policy applies."]}
};
function openInfo(name){
  const info = INFO[name]; if(!info) return;
  const panel=$("[data-info-panel]"); if(!panel) return;
  closeCart(); closeProduct();
  $("[data-info-eyebrow]").textContent = info.eyebrow;
  $("[data-info-title]").textContent = info.title;
  const body=$("[data-info-body]");
  const nodes = info.body.map(t=>el("p","",t));
  if(info.mail){
    const a=el("a","info-mail","fibonixdilta@gmail.com");
    a.href="mailto:fibonixdilta@gmail.com?subject="+
      encodeURIComponent("Avilton ACCC — customer question");
    nodes.splice(1,0,a);
  }
  body.replaceChildren(...nodes);
  openPanel("[data-info-panel]");
}
function openPanel(selector){
  closePanels();
  const p=$(selector); if(!p) return false;
  smoothShow(p,"panel"); p.scrollTop=0;
  pushOverlay("panel");
  p.querySelector("[data-close-panel]")?.focus({preventScroll:true});
  return true;
}
function goTo(name){
  if(name==="home"){ requestCloseOverlays(); window.scrollTo({top:0}); return; }
  closeCart(); closeProduct();
  if(name==="books"){
    if(openPanel("[data-books-panel]")) return;
  }
  if(name==="about" && openPanel("[data-about-panel]")) return;
  const target=document.getElementById(name);
  if(target) target.scrollIntoView({behavior:"smooth"});
  else navigateWithTransition("index.html");
}
function bindChrome(){
  $$("[data-nav]").forEach(b=>b.addEventListener("click",()=>goTo(b.dataset.nav)));
  $$("[data-info]").forEach(b=>b.addEventListener("click",()=>openInfo(b.dataset.info)));
  $$("[data-open-cart]").forEach(b=>b.addEventListener("click",openCart));
  $("[data-close-cart]")?.addEventListener("click",requestCloseOverlays);
  $("[data-cart-overlay]")?.addEventListener("click",requestCloseOverlays);
  $("[data-close-product]")?.addEventListener("click",requestCloseOverlays);
  $("[data-product-overlay]")?.addEventListener("click",requestCloseOverlays);
  $("[data-cart-shop]")?.addEventListener("click",()=>goTo("books"));
  $("[data-clear-filter]")?.addEventListener("click",()=>{
    activeCategory="All"; searchTerm="";
    const s=$("[data-search]"); if(s)s.value="";
    renderChips(); renderBooks();
  });
  $("[data-search]")?.addEventListener("input",(e)=>{
    searchTerm=e.target.value; renderBooks();
  });
  $$("[data-close-panel]").forEach(b=>b.addEventListener("click",requestCloseOverlays));
  document.addEventListener("keydown",(e)=>{
    if(e.key==="Escape") requestCloseOverlays();
  });
  document.addEventListener("click",(e)=>{
    const a=e.target.closest && e.target.closest("a[href]");
    if(!a || a.target==="_blank" || e.metaKey || e.ctrlKey || e.shiftKey) return;
    let url; try{ url=new URL(a.href,window.location.href); }catch{ return; }
    if(url.origin!==window.location.origin) return; /* Whop checkout untouched */
    if(!/\/(index|books|product|about)\.html$/.test(url.pathname)) return;
    if(url.href===window.location.href) return;
    e.preventDefault();
    navigateWithTransition(url.href);
  });
}


/* PC-size stage: 1600x900 composition scaled proportionally to fit any
   screen (phone included) with no cropping and no horizontal scroll. */
function fitPcStage(){
  /* v40: on desktop reserve the customer-bar strip below the stage so it
     can never overlap the cards/guide; the book page keeps full scale. */
  const reserve=window.innerWidth>760?92:0;
  const scale=Math.min(window.innerWidth/1600,(window.innerHeight-reserve)/900);
  const bookScale=Math.min(window.innerWidth/1600,window.innerHeight/900);
  document.documentElement.style.setProperty("--pc-scale", String(scale));
  document.documentElement.style.setProperty("--book-scale", String(bookScale));
  const stage=$("[data-pc-stage]");
  if(stage) stage.style.setProperty("--pc-scale", String(scale));
}
window.addEventListener("resize", fitPcStage);
window.addEventListener("orientationchange", fitPcStage);

async function start(){
  fitPcStage();
  initHistory();
  bindChrome();
  const status=$("[data-status]");
  try{ await loadCatalogue(); }
  catch{ if(status) status.textContent="The books could not be loaded. Please refresh the page."; return; }
  loadCart();
  if(document.body.dataset.page==="product") renderProductPage();
  else { renderFeatured(); renderChips(); renderBooks(); }
  renderCart();
}
start();
