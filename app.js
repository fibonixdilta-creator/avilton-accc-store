"use strict";
/* Avilton ACCC — full working store. No eval/innerHTML; catalogue validated;
   cart stores id+qty only, prices re-read from catalogue; checkout goes to
   PayPal's official webscr page for the business email in config.js. */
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
const money = (v) => new Intl.NumberFormat("en-IE",{style:"currency",currency:"EUR"}).format(v);
function el(tag, cls, text){ const n=document.createElement(tag);
  if(cls) n.className=cls; if(text!==undefined) n.textContent=text; return n; }
let toastTimer = null;
function toast(msg){ const t=$("[data-toast]"); if(!t) return;
  t.textContent=msg; t.hidden=false; clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{t.hidden=true;},2600); }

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
    price:Math.round(raw.price*100)/100,sample:raw.sample===true});
}
async function loadCatalogue(){
  const r = await fetch("products.json",{credentials:"same-origin"});
  if(!r.ok) throw new Error("catalogue");
  const data = await r.json();
  if(!data||!Array.isArray(data.products)) throw new Error("catalogue");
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

/* ---------- checkout ---------- */
function paypalUrl(deliveryEmail){
  const business = typeof CONFIG.paypalBusinessEmail==="string"
    ? CONFIG.paypalBusinessEmail.trim() : "";
  if(!EMAIL_PATTERN.test(business)) return null;
  const total = cartTotal(); if(!(total>0) || !cart.size) return null;
  const items = [...cart].map(([id,qty])=>{
    const p = catalogue.get(id); return p ? p.title+(qty>1?" x"+qty:"") : null;
  }).filter(Boolean);
  if(!items.length) return null;
  const url = new URL("https://www.paypal.com/cgi-bin/webscr");
  url.searchParams.set("cmd","_xclick");
  url.searchParams.set("business",business);
  url.searchParams.set("item_name",("Avilton ACCC — "+items.join(", ")).slice(0,127));
  url.searchParams.set("amount",total.toFixed(2));
  url.searchParams.set("currency_code","EUR");
  url.searchParams.set("no_shipping","1");
  if(deliveryEmail && EMAIL_PATTERN.test(deliveryEmail))
    url.searchParams.set("custom",deliveryEmail.slice(0,256));
  return url.protocol==="https:"&&url.hostname==="www.paypal.com" ? url.href : null;
}
function onCheckout(event){
  event.preventDefault();
  const email = $("[data-checkout-email]"), error = $("[data-checkout-error]"),
        note = $("[data-checkout-note]");
  const showError = (m)=>{ if(error){error.textContent=m;error.hidden=!m;} };
  if(!cart.size){ showError("Your cart is empty — add a book first."); return; }
  if(!email || !EMAIL_PATTERN.test(email.value.trim())){
    showError("Please enter a valid email — your book is delivered there.");
    email?.focus(); return;
  }
  showError("");
  const url = paypalUrl(email.value.trim());
  if(!url){
    if(note) note.textContent =
      "Payment could not open — please try again. " +
      "Your cart and email are saved on this device.";
    try{ localStorage.setItem("avilton-checkout-email", email.value.trim()); }catch{}
    toast("Payment could not open — please try again");
    return;
  }
  try{ localStorage.setItem("avilton-checkout-email", email.value.trim()); }catch{}
  window.open(url,"_blank","noopener,noreferrer");
  toast("Opening PayPal — your book is emailed to you after payment");
}

/* ---------- rendering ---------- */
function coverNode(p){
  const c = el("div","cover cover-"+p.theme);
  c.append(el("span","cover-author",p.author),
           el("span","cover-title",p.title),
           el("span","cover-format",p.format+" · "+p.pages+" pages"));
  return c;
}
function productCard(p){
  const card = el("article","card");
  const coverBtn = el("button","card-cover-link");
  coverBtn.type="button"; coverBtn.setAttribute("aria-label","View "+p.title);
  coverBtn.append(coverNode(p));
  coverBtn.addEventListener("click",()=>openProduct(p.id));
  card.append(coverBtn);
  if(p.sample) card.append(el("span","sample-badge","Sample"));
  card.append(el("h3","card-title",p.title));
  card.append(el("p","card-meta",p.category+" · "+p.pages+" Pages · "+p.format));
  card.append(el("p","card-desc",p.description));
  card.append(el("p","card-price",money(p.price)));
  const actions = el("div","card-actions");
  const download = el("button","btn btn-primary","Download Now"); download.type="button";
  download.addEventListener("click",()=>openProduct(p.id));
  const add = el("button","btn btn-cart","Add to Cart"); add.type="button";
  add.addEventListener("click",()=>addToCart(p.id));
  actions.append(download,add); card.append(actions);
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
function stageCover(p){
  const kind = p.id.includes("golden") ? "golden"
    : p.id.includes("nocturne") ? "nocturne"
    : p.id.includes("verdant") ? "verdant" : "modern";
  const c = el("div","stage-cover cover-art-"+kind);
  c.setAttribute("aria-hidden","true");
  if(kind==="golden") c.append(el("span","art-title",p.title));
  if(kind==="nocturne"){
    for(const [x,y] of [[18,16],[72,12],[30,68],[80,60],[55,26],[12,45],[88,34]]){
      const st=el("span","art-star"); st.style.left=x+"%"; st.style.top=y+"%"; c.append(st);
    }
  }
  if(kind==="verdant"){
    for(let i=0;i<7;i++){
      const leaf=el("span","art-leaf");
      leaf.style.left=(30+ (i%2? 22:-4))+"%";
      leaf.style.top=(8+i*12)+"%";
      leaf.style.transform="rotate("+(i%2?38:-38)+"deg)";
      c.append(leaf);
    }
  }
  return c;
}
function renderFeatured(){
  const box=$("[data-featured]"); if(!box) return;
  box.replaceChildren(...[...catalogue.values()].slice(0,4).map(p=>{
    const card=el("article","stage-card");
    card.append(stageCover(p));
    card.append(el("h3","",p.title));
    card.append(el("p","stage-meta",p.category+" • "+p.pages+" Pages"));
    card.append(el("p","stage-price",money(p.price)));
    const btn=el("button","btn-download","Download Now"); btn.type="button";
    btn.setAttribute("aria-label","Download "+p.title);
    btn.addEventListener("click",()=>openProduct(p.id));
    card.append(btn);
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
    row.append(el("div","cart-thumb cover-"+p.theme));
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
    const remove=el("button","remove-button","Remove"); remove.type="button";
    remove.setAttribute("aria-label","Remove "+p.title+" from cart");
    remove.addEventListener("click",()=>{ setQty(id,0); toast(p.title+" removed"); });
    row.append(info,remove); return row;
  });
  box.replaceChildren(...rows);
  if(empty) empty.hidden = cart.size>0;
  if(total) total.textContent = money(cartTotal());
  if(note && cart.size) note.textContent = paypalUrl()
    ? "You will finish payment securely on PayPal. Your book is emailed to you after payment."
    : "Add a book to check out with PayPal.";
  if(note && !cart.size) note.textContent="";
}

/* ---------- product modal / page ---------- */
function detailNode(p){
  const wrap=el("div","detail");
  const left=el("div"); left.append(coverNode(p));
  const info=el("div");
  if(p.sample) info.append(el("span","sample-badge","Sample — real books coming"));
  const h=el("h2","detail-title",p.title); h.id="modal-title"; info.append(h);
  info.append(el("p","card-meta","by "+p.author));
  const stars=el("p","stars","★★★★★"); stars.setAttribute("aria-label","Rated five stars");
  info.append(stars);
  info.append(el("p","detail-desc",p.description));
  const facts=el("ul","detail-facts");
  for(const [k,v] of [["Category",p.category],["Format",p.format],
      ["Pages",String(p.pages)],["Language",p.language],
      ["Delivery","Instant download by email after payment"]]){
    const li=el("li"); li.append(el("strong","",k+": "),document.createTextNode(v));
    facts.append(li);
  }
  info.append(facts);
  info.append(el("p","detail-price",money(p.price)));
  const actions=el("div","detail-actions");
  const add=el("button","btn btn-cart","Add to Cart"); add.type="button";
  add.addEventListener("click",()=>{ closeProduct(); addToCart(p.id); });
  const buy=el("button","btn btn-buy","Buy Now"); buy.type="button";
  buy.addEventListener("click",()=>{
    if(!cart.has(p.id)) setQty(p.id,1);
    closeProduct(); openCart();
    $("[data-checkout-email]")?.focus();
  });
  actions.append(add,buy); info.append(actions);
  wrap.append(left,info); return wrap;
}
function openProduct(id){
  const p=catalogue.get(id); if(!p) return;
  const modal=$("[data-product-modal]"), detail=$("[data-product-detail]");
  if(modal&&detail){
    detail.replaceChildren(detailNode(p));
    modal.hidden=false;
    const ov=$("[data-product-overlay]"); if(ov) ov.hidden=false;
    document.body.style.overflow="hidden";
    $("[data-close-product]")?.focus();
  } else {
    window.location.href="product.html?id="+encodeURIComponent(id);
  }
}
function closeProduct(){
  const modal=$("[data-product-modal]"); if(modal) modal.hidden=true;
  const ov=$("[data-product-overlay]"); if(ov) ov.hidden=true;
  document.body.style.overflow="";
}
function renderProductPage(){
  const detail=$("[data-product-detail]"); if(!detail) return;
  const id=new URLSearchParams(window.location.search).get("id")||"";
  const p=ID_PATTERN.test(id)?catalogue.get(id):undefined;
  const status=$("[data-status]");
  if(!p){ if(status) status.textContent="This book was not found. Please choose from the collection."; }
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
  d.hidden=false;o.hidden=false;document.body.style.overflow="hidden";
  $("[data-close-cart]")?.focus();
}
function closeCart(){
  const d=$("[data-cart-drawer]"),o=$("[data-cart-overlay]");
  if(d)d.hidden=true; if(o)o.hidden=true; document.body.style.overflow="";
}
function closePanels(){
  for(const s of ["[data-books-panel]","[data-about-panel]"]){
    const p=$(s); if(p) p.hidden=true;
  }
}
function openPanel(selector){
  closePanels();
  const p=$(selector); if(!p) return false;
  p.hidden=false; p.scrollTop=0;
  p.querySelector("[data-close-panel]")?.focus({preventScroll:true});
  return true;
}
function goTo(name){
  closeCart(); closeProduct();
  if(name==="home"){ closePanels(); window.scrollTo({top:0}); return; }
  if(name==="books"||name==="categories"){
    if(openPanel("[data-books-panel]")){
      if(name==="categories"){
        $("[data-category-chips] .chip")?.focus({preventScroll:true});
        toast("Choose a category to filter the books");
      }
      return;
    }
  }
  if(name==="about" && openPanel("[data-about-panel]")) return;
  const target=document.getElementById(name);
  if(target) target.scrollIntoView({behavior:"smooth"});
  else window.location.href="index.html";
}
function bindChrome(){
  $$("[data-nav]").forEach(b=>b.addEventListener("click",()=>goTo(b.dataset.nav)));
  $$("[data-open-cart]").forEach(b=>b.addEventListener("click",openCart));
  $("[data-close-cart]")?.addEventListener("click",closeCart);
  $("[data-cart-overlay]")?.addEventListener("click",closeCart);
  $("[data-close-product]")?.addEventListener("click",closeProduct);
  $("[data-product-overlay]")?.addEventListener("click",closeProduct);
  $("[data-checkout-form]")?.addEventListener("submit",onCheckout);
  $("[data-cart-shop]")?.addEventListener("click",()=>goTo("books"));
  $("[data-clear-filter]")?.addEventListener("click",()=>{
    activeCategory="All"; searchTerm="";
    const s=$("[data-search]"); if(s)s.value="";
    renderChips(); renderBooks();
  });
  $("[data-search]")?.addEventListener("input",(e)=>{
    searchTerm=e.target.value; renderBooks();
  });
  $$("[data-close-panel]").forEach(b=>b.addEventListener("click",closePanels));
  document.addEventListener("keydown",(e)=>{
    if(e.key==="Escape"){ closeCart(); closeProduct(); closePanels(); }
  });
  try{
    const saved=localStorage.getItem("avilton-checkout-email");
    const email=$("[data-checkout-email]");
    if(saved&&email) email.value=saved;
  }catch{}
}

async function start(){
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
