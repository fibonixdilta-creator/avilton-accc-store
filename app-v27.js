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

/* ---------- smooth luxury transitions (short, never blocking) ---------- */
const REDUCED_MOTION = typeof matchMedia==="function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;
function smoothShow(node){
  if(!node) return;
  clearTimeout(node._avHideTimer);
  node.hidden=false;
  if(REDUCED_MOTION) return;
  node.classList.remove("av-leaving","av-enter");
  void node.offsetWidth; /* restart the entrance animation */
  node.classList.add("av-enter");
  setTimeout(()=>node.classList.remove("av-enter"),400);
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
    window.location.replace("index.html");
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
    cover:/^book-[a-z0-9-]+\.webp$/.test(raw.cover||"")?raw.cover:null});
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
function buildPaypalUrl(items,total,deliveryEmail,opts={}){
  const business = typeof CONFIG.paypalBusinessEmail==="string"
    ? CONFIG.paypalBusinessEmail.trim() : "";
  if(!EMAIL_PATTERN.test(business)) return null;
  if(!(total>0) || !items.length) return null;
  const url = new URL("https://www.paypal.com/cgi-bin/webscr");
  url.searchParams.set("cmd","_xclick");
  url.searchParams.set("business",business);
  url.searchParams.set("item_name",("Avilton ACCC — "+items.join(", ")).slice(0,127));
  url.searchParams.set("amount",total.toFixed(2));
  url.searchParams.set("currency_code","EUR");
  url.searchParams.set("no_shipping","1");
  if(opts.card){
    /* Guest card checkout: land directly on PayPal's official card form
       (no PayPal account needed), same amount and delivery email. */
    url.searchParams.set("landing_page","billing");
    url.searchParams.set("useraction","commit");
  }
  if(deliveryEmail && EMAIL_PATTERN.test(deliveryEmail))
    url.searchParams.set("custom",deliveryEmail.slice(0,256));
  return url.protocol==="https:"&&url.hostname==="www.paypal.com" ? url.href : null;
}
function guestCardUrl(order){
  if(!order||!(order.total>0)) return null;
  return buildPaypalUrl(order.items,order.total,order.email||"",{card:true});
}
function paypalUrl(deliveryEmail){
  const items = [...cart].map(([id,qty])=>{
    const p = catalogue.get(id); return p ? p.title+(qty>1?" x"+qty:"") : null;
  }).filter(Boolean);
  return buildPaypalUrl(items,cartTotal(),deliveryEmail);
}
/* Buy Now: straight to PayPal for this one book at its catalogue price,
   without touching the customer's cart. */
function buyNow(p){
  let saved = "";
  try{ saved = localStorage.getItem("avilton-checkout-email")||""; }catch{}
  const url = buildPaypalUrl([p.title],p.price,
    EMAIL_PATTERN.test(saved) ? saved : "");
  if(!url){ toast("Payment could not open — please try again"); return; }
  window.open(url,"_blank","noopener,noreferrer");
  toast("Opening PayPal — your book is emailed to you after payment");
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

/* ---------- PayPal Checkout SDK: PayPal button + official CardFields ----------
   The card number / expiry / CVV / name inputs are PayPal-hosted iframes
   (components=card-fields): this store never sees or stores card details.
   Both the PayPal button and CardFields create and capture the order
   client-side through the official SDK (actions.order.create /
   actions.order.capture) at catalogue prices in EUR — no Worker secrets.
   Success is shown only after capture returns COMPLETED.
   The PayPal button stays visible even if CardFields is not eligible. */
const PAYPAL_CLIENT_ID = typeof CONFIG.paypalClientId==="string"
  && /^[A-Za-z0-9_-]{10,}$/.test(CONFIG.paypalClientId.trim())
  ? CONFIG.paypalClientId.trim() : "";
let paypalSdkPromise = null;
function loadPayPalSdk(){
  if(!PAYPAL_CLIENT_ID) return Promise.resolve(null);
  if(window.paypal && window.paypal.Buttons) return Promise.resolve(window.paypal);
  if(paypalSdkPromise) return paypalSdkPromise;
  paypalSdkPromise = new Promise((resolve)=>{
    const s=document.createElement("script");
    s.src="https://www.paypal.com/sdk/js?client-id="+
      encodeURIComponent(PAYPAL_CLIENT_ID)+
      "&currency=EUR&intent=capture&components=buttons,card-fields&enable-funding=card";
    s.async=true;
    s.onload=()=>resolve(window.paypal&&window.paypal.Buttons?window.paypal:null);
    s.onerror=()=>{ paypalSdkPromise=null; resolve(null); };
    document.head.append(s);
  });
  return paypalSdkPromise;
}
function paymentConfirmed(details,deliveryEmail,clearTheCart){
  const name=details?.payer?.name?.given_name||"";
  const email=deliveryEmail||details?.payer?.email_address||"your email";
  if(clearTheCart){ cart.clear(); saveCart(); renderCart(); }
  const note=$("[data-checkout-note]");
  if(note) note.textContent="Payment confirmed"+(name?", "+name:"")+
    " — your book is being sent to "+email+". Please check your inbox and spam folder.";
  toast("Payment confirmed — your book is on its way to "+email);
}
/* Client-side order creation/capture through the official SDK only.
   Amounts come from the live catalogue/cart order in EUR. */
function clientOrderPayload(order){
  return {intent:"CAPTURE",purchase_units:[{
    description:("Avilton ACCC — "+order.items.join(", ")).slice(0,127),
    custom_id:(order.email||"").slice(0,127),
    amount:{currency_code:"EUR",value:order.total.toFixed(2)}}]};
}
async function createClientOrder(actions,order){
  if(!order||!(order.total>0)) throw new Error("empty order");
  if(!actions?.order?.create) throw new Error("PayPal order creation unavailable");
  const id=await actions.order.create(clientOrderPayload(order));
  if(!id) throw new Error("PayPal returned no order id");
  return id;
}
async function captureClientOrder(actions){
  if(!actions?.order?.capture) throw new Error("PayPal capture unavailable");
  const details=await actions.order.capture();
  if(details?.status!=="COMPLETED")
    throw new Error("capture was not completed");
  return details;
}
let cardFieldSeq=0;
function cardFieldShell(labelText,hostClass){
  const wrap=el("label","card-field");
  wrap.append(el("span","card-field-label",labelText));
  const host=el("div","card-field-host "+hostClass);
  host.id="avilton-card-field-"+(++cardFieldSeq);
  wrap.append(host);
  return {wrap,host};
}
/* Renders PayPal button + official card fields into `box`.
   mode "sheet" (book page): a Debit/Credit Card button opens a luxury
   sheet with the fields, so the approved 1600x900 page is untouched.
   mode "inline" (cart): the fields are visible directly in the drawer.
   getOrder(options) reads the live catalogue/cart order or returns null. */
async function renderPayPalCheckout(box,getOrder,onRendered,options={}){
  if(!box) return;
  const mode=options.mode==="inline"?"inline":"sheet";
  box.replaceChildren();
  box.append(el("p","paypal-heading","◆  Secure checkout  ◆"));
  const paypalSlot=el("div","paypal-slot"); box.append(paypalSlot);
  const paypalFallback=el("button","card-toggle-button paypal-fallback-button",
    "Pay with PayPal");
  paypalFallback.type="button"; paypalFallback.setAttribute("data-paypal-fallback","");
  paypalFallback.addEventListener("click",()=>{
    const order=getOrder({forCard:false,emailInput});
    const url=order?buildPaypalUrl(order.items,order.total,order.email||""):null;
    if(!url){ toast("Please enter a valid email for delivery first"); return; }
    window.open(url,"_blank","noopener,noreferrer");
    toast("Opening PayPal — your book is emailed to you after payment");
  });
  paypalSlot.append(paypalFallback);

  /* ----- card form (official PayPal-hosted fields) ----- */
  const cardForm=el("div","card-form av-card-unavailable"); /* fields stay hidden until PayPal confirms eligibility + render */
  cardForm.setAttribute("data-card-form","");
  let emailInput=null;
  if(options.includeEmail){
    const emailWrap=el("label","card-field card-email-field");
    emailWrap.append(el("span","card-field-label","Email for delivery"));
    emailInput=document.createElement("input");
    emailInput.type="email"; emailInput.className="card-email-input";
    emailInput.placeholder="you@example.com"; emailInput.autocomplete="email";
    emailInput.setAttribute("data-card-email","");
    try{ emailInput.value=localStorage.getItem("avilton-checkout-email")||""; }catch{}
    emailWrap.append(emailInput); cardForm.append(emailWrap);
  }
  const nameF=cardFieldShell("Name on card","card-name-host");
  const numberF=cardFieldShell("Card number","card-number-host");
  const expiryF=cardFieldShell("Expiry date","card-expiry-host");
  const cvvF=cardFieldShell("CVV","card-cvv-host");
  const expiryRow=el("div","card-field-row");
  expiryRow.append(expiryF.wrap,cvvF.wrap);
  const hosts={cardNameField:nameF,cardNumberField:numberF,
    cardExpiryField:expiryF,cardCvvField:cvvF};
  const payButton=el("button","card-pay-button","Pay by card");
  payButton.type="button"; payButton.setAttribute("data-card-pay","");
  const payTotal=el("span","card-pay-total","");
  payTotal.setAttribute("data-card-pay-total","");
  payButton.append(document.createTextNode(" "),payTotal);
  const status=el("p","card-status",""); status.setAttribute("role","status");
  status.setAttribute("aria-live","polite"); status.hidden=true;
  const fallbackSlot=el("div","paypal-slot card-fallback-slot");
  fallbackSlot.hidden=true;
  cardForm.append(nameF.wrap,numberF.wrap,expiryRow,payButton,status,fallbackSlot);

  const state={cardFields:null,rendering:null,ready:false,processing:false,
    succeeded:false,currentOrder:null,stage:"idle",eligibility:"unknown"};
  const setStatus=(msg,kind="")=>{
    status.textContent=msg; status.hidden=!msg;
    status.className="card-status"+(kind?" card-status-"+kind:"");
  };
  const refreshPayLabel=()=>{
    const order=getOrder({forCard:false,emailInput,quiet:true});
    payTotal.textContent=order&&order.total>0?money(order.total):"";
  };
  const markValidity=(fields)=>{
    if(!fields) return;
    for(const [key,shell] of Object.entries(hosts)){
      const f=fields[key];
      if(f) shell.wrap.classList.toggle("card-field-invalid",
        !f.isEmpty&&!f.isValid);
    }
  };

  let sheet=null;
  if(mode==="sheet"){
    document.querySelector("[data-card-sheet]")?.remove();
    sheet=el("div","card-sheet"); sheet.hidden=true;
    sheet.setAttribute("data-card-sheet","");
    sheet.setAttribute("role","dialog"); sheet.setAttribute("aria-modal","true");
    sheet.setAttribute("aria-label","Pay by debit or credit card");
    const panel=el("div","card-sheet-panel");
    const close=el("button","card-sheet-close","×"); close.type="button";
    close.setAttribute("aria-label","Close card payment");
    close.addEventListener("click",()=>smoothHide(sheet));
    panel.append(close,
      el("p","card-sheet-eyebrow","◆  Avilton ACCC  ◆"),
      el("h3","card-sheet-title","Pay by Card"),
      el("p","card-sheet-sub",
        "Enter your card details securely — hosted by PayPal, never stored by us."),
      cardForm);
    sheet.append(panel);
    sheet.addEventListener("click",(e)=>{ if(e.target===sheet) smoothHide(sheet); });
    sheet.addEventListener("keydown",(e)=>{
      if(e.key==="Escape"){ e.stopPropagation(); smoothHide(sheet); }
    });
    document.body.append(sheet);
    const toggle=el("button","card-toggle-button","Debit or Credit Card");
    toggle.type="button"; toggle.setAttribute("data-card-toggle","");
    toggle.addEventListener("click",async()=>{
      refreshPayLabel();
      const eligible=await ensureCardFields();
      if(eligible){ smoothShow(sheet);
        (emailInput&&!EMAIL_PATTERN.test(emailInput.value.trim())
          ? emailInput : close).focus({preventScroll:true});
        return;
      }
      /* Not eligible here (e.g. Morocco): official PayPal guest card page. */
      const order=getOrder({forCard:true,emailInput,quiet:true});
      if(order&&EMAIL_PATTERN.test(order.email||"")&&openGuestCard(order)) return;
      smoothShow(sheet);
      (emailInput||close).focus({preventScroll:true});
    });
    box.append(toggle);
  } else {
    const toggle=el("button","card-toggle-button","Debit or Credit Card");
    toggle.type="button"; toggle.setAttribute("data-card-toggle","");
    cardForm.hidden=true;
    toggle.addEventListener("click",async()=>{
      refreshPayLabel();
      const eligible=await ensureCardFields();
      if(eligible){ smoothShow(cardForm); return; }
      const order=getOrder({forCard:true,emailInput});
      if(order&&openGuestCard(order)) return;
      smoothShow(cardForm);
    });
    box.append(el("p","card-divider","— or pay by card —"),toggle,cardForm);
  }
  /* Card + PayPal options are visible immediately, before any SDK load:
     Buy Now / fallback checkout never stands alone. */
  box.hidden=false; onRendered?.();
  refreshPayLabel();

  function openGuestCard(order){
    const url=guestCardUrl(order);
    if(!url) return false;
    try{ if(order.email) localStorage.setItem(
      "avilton-checkout-email",order.email); }catch{}
    window.open(url,"_blank","noopener,noreferrer");
    toast("Opening PayPal secure card payment — no PayPal account needed");
    return true;
  }
  const paypal=await loadPayPalSdk();
  if(!paypal||!box.isConnected){
    state.eligibility="ineligible";
    cardForm.classList.add("av-card-unavailable");
    payButton.disabled=false;
    payButton.firstChild.textContent="Continue to secure card payment";
    setStatus("You will finish card payment securely on PayPal's official "+
      "guest card page — no PayPal account needed.");
    return;
  }

  /* ----- PayPal button (login with email) — always kept visible ----- */
  let paypalRendered=false;
  try{
    const buttons=paypal.Buttons({
      fundingSource:paypal.FUNDING.PAYPAL,
      style:{layout:"vertical",shape:"pill",height:52,color:"gold",label:"paypal"},
      onClick:(data,actions)=>{
        const order=getOrder({forCard:false,emailInput});
        return order&&order.total>0 ? actions.resolve() : actions.reject();
      },
      createOrder:(data,actions)=>
        createClientOrder(actions,getOrder({forCard:false,emailInput})),
      onApprove:async(data,actions)=>{
        try{
          const order=getOrder({forCard:false,emailInput,quiet:true});
          const details=await captureClientOrder(actions);
          paymentConfirmed(details,order?.email,order?.fromCart===true);
        }catch{
          toast("Payment was approved but confirmation failed — "+
            "please contact us before paying again");
        }
      },
      onError:()=>toast("Payment could not be completed — please try again")
    });
    if(buttons.isEligible()){
      await buttons.render(paypalSlot);
      paypalRendered=true;
    }
  }catch{ /* fallback button stays */ }
  if(paypalRendered) paypalFallback.hidden=true;
  refreshPayLabel();

  /* ----- official CardFields ----- */
  async function showCardUnavailable(){
    state.ready=false; state.eligibility="ineligible";
    cardForm.classList.add("av-card-unavailable");
    payButton.disabled=false;
    payButton.firstChild.textContent="Continue to secure card payment";
    refreshPayLabel();
    setStatus("Card fields are not available in this country yet. "+
      "Continue to PayPal's official guest card page to pay by card — "+
      "no PayPal account needed.");
  }
  function ensureCardFields(){
    if(state.eligibility==="ineligible") return Promise.resolve(false);
    if(state.ready) return Promise.resolve(true);
    if(state.rendering) return state.rendering;
    state.rendering=(async()=>{
      if(typeof paypal.CardFields!=="function"){ await showCardUnavailable(); return false; }
      const fieldStyle={input:{"font-size":"16px","font-family":"Montserrat, sans-serif",
        color:"#F5EBD4"},".invalid":{color:"#FFB4A2"},
        "::placeholder":{color:"#B9A87F"}};
      let cardFields;
      try{
        cardFields=paypal.CardFields({
          style:fieldStyle,
          inputEvents:{onChange:(data)=>markValidity(data?.fields)},
          createOrder:async(data,actions)=>{
            const order=state.currentOrder||
              getOrder({forCard:true,emailInput});
            if(!order||!(order.total>0)) throw new Error("empty order");
            state.currentOrder=order; state.stage="create";
            return createClientOrder(actions,order);
          },
          onApprove:async(data,actions)=>{
            const order=state.currentOrder||
              getOrder({forCard:true,emailInput,quiet:true});
            state.stage="capture";
            let details;
            try{ details=await captureClientOrder(actions); }
            catch{
              setStatus("Your card was approved but confirmation failed. "+
                "Please contact us before paying again so we can check "+
                "your order.","error");
              throw new Error("capture failed");
            }
            state.stage="done"; state.succeeded=true;
            setStatus("Payment confirmed — your book is being sent to "+
              (order?.email||"your email")+
              ". Please check your inbox and spam folder.","success");
            paymentConfirmed(details,order?.email,order?.fromCart===true);
          },
          onError:()=>{
            if(!state.succeeded) setStatus(
              "Card payment could not be completed. Check your card details "+
              "and try again, or use the PayPal button above.","error");
          }
        });
      }catch{ await showCardUnavailable(); return false; }
      if(!cardFields.isEligible()){ await showCardUnavailable(); return false; }
      state.cardFields=cardFields;
      try{
        await Promise.all([
          cardFields.NameField({placeholder:"Name on card"})
            .render("#"+nameF.host.id),
          cardFields.NumberField({placeholder:"1234 5678 9012 3456"})
            .render("#"+numberF.host.id),
          cardFields.ExpiryField({placeholder:"MM / YY"})
            .render("#"+expiryF.host.id),
          cardFields.CVVField({placeholder:"CVV"})
            .render("#"+cvvF.host.id),
        ]);
        state.ready=true; state.eligibility="eligible";
        cardForm.classList.remove("av-card-unavailable");
        payButton.disabled=state.succeeded;
        setStatus("Secure card fields hosted by PayPal — "+
          "we never see or store your card details.");
        return true;
      }catch{ await showCardUnavailable(); return false; }
    })();
    return state.rendering;
  }
  payButton.addEventListener("click",async()=>{
    if(state.processing||state.succeeded) return;
    if(emailInput&&!EMAIL_PATTERN.test(emailInput.value.trim())){
      setStatus("Please enter a valid email — your book is delivered there.","error");
      emailInput.focus(); return;
    }
    const order=getOrder({forCard:true,emailInput});
    if(!order||!(order.total>0)){
      setStatus("Please enter a valid email for delivery, then try again.","error");
      return;
    }
    state.currentOrder=order;
    const eligible=await ensureCardFields();
    if(!eligible||!state.ready||!state.cardFields){
      if(!openGuestCard(order))
        setStatus("Card payment could not open — please try again.","error");
      return;
    }
    /* Real validation by PayPal before any charge is attempted. */
    try{
      const formState=await state.cardFields.getState?.();
      if(formState){
        markValidity(formState.fields);
        if(!formState.isFormValid){
          setStatus("Please complete your card details correctly — "+
            "name, card number, expiry date and CVV are all required.","error");
          return;
        }
      }
    }catch{ /* submit() below validates again */ }
    state.processing=true; state.stage="submit";
    payButton.disabled=true;
    const label=payButton.firstChild;
    const original=label.textContent; label.textContent="Processing…";
    setStatus("Processing your card payment securely with PayPal…");
    try{
      await state.cardFields.submit();
      if(!state.succeeded)
        setStatus("Payment submitted — please wait for confirmation.","success");
    }catch{
      if(!state.succeeded) setStatus(state.stage==="capture"
        ? "Your card was approved but confirmation failed. Please contact us "+
          "before paying again so we can check your order."
        : "Card payment could not be completed and no charge was confirmed. "+
          "Check your card details and try again, or use the PayPal button above.",
        "error");
    }finally{
      state.processing=false;
      payButton.disabled=state.succeeded;
      label.textContent=state.succeeded?"Payment confirmed":original;
      refreshPayLabel();
    }
  });
  box._resetCardPayment=()=>{
    if(state.processing) return;
    state.succeeded=false; state.currentOrder=null; state.stage="idle";
    payButton.disabled=!(state.ready||state.eligibility==="ineligible");
    payButton.firstChild.textContent=state.eligibility==="ineligible"
      ? "Continue to secure card payment" : "Pay by card";
    if(state.ready) setStatus("Secure card fields hosted by PayPal — "+
      "we never see or store your card details.");
    refreshPayLabel();
  };
  /* inline fields open from the always-visible card button */
}
function cartOrder(options={}){
  const email=$("[data-checkout-email]"), error=$("[data-checkout-error]");
  const showError=(m)=>{ if(error){error.textContent=m;error.hidden=!m;} };
  if(!cart.size){
    if(!options.quiet) showError("Your cart is empty — add a book first.");
    return null;
  }
  if(!email||!EMAIL_PATTERN.test(email.value.trim())){
    if(options.quiet) return {items:[...cart].map(([id,qty])=>{
        const p=catalogue.get(id); return p?p.title+(qty>1?" x"+qty:""):"";
      }).filter(Boolean),
      lineItems:[...cart].map(([id,qty])=>({id,qty})),
      total:cartTotal(),email:"",fromCart:true};
    showError("Please enter a valid email — your book is delivered there.");
    email?.focus(); return null;
  }
  showError("");
  try{ localStorage.setItem("avilton-checkout-email",email.value.trim()); }catch{}
  return {items:[...cart].map(([id,qty])=>{
      const p=catalogue.get(id); return p?p.title+(qty>1?" x"+qty:""):"";
    }).filter(Boolean),
    lineItems:[...cart].map(([id,qty])=>({id,qty})),
    total:cartTotal(),email:email.value.trim(),fromCart:true};
}
function bookOrder(p,options={}){
  let saved="";
  try{ saved=localStorage.getItem("avilton-checkout-email")||""; }catch{}
  const typed=options.emailInput?.value?.trim()||"";
  const email=EMAIL_PATTERN.test(typed)?typed:
    (EMAIL_PATTERN.test(saved)?saved:"");
  if(options.forCard&&!EMAIL_PATTERN.test(email)) return null;
  if(email) try{ localStorage.setItem("avilton-checkout-email",email); }catch{}
  return {items:[p.title],lineItems:[{id:p.id,qty:1}],total:p.price,
    email,fromCart:false};
}

/* ---------- rendering ---------- */
function coverNode(p){
  const img=document.createElement("img");
  img.className="cover-img"; img.src=p.cover||"hall-luxury-v15.webp"; img.alt=p.title+" — 3D hardcover";
  img.loading="eager"; img.decoding="sync";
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
function renderFeatured(){
  const box=$("[data-featured]"); if(!box) return;
  box.replaceChildren(...[...catalogue.values()].slice(0,4).map(p=>{
    const card=el("article","stage-card");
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
    const remove=el("button","remove-button","Remove"); remove.type="button";
    remove.setAttribute("aria-label","Remove "+p.title+" from cart");
    remove.addEventListener("click",()=>{ setQty(id,0); toast(p.title+" removed"); });
    row.append(info,remove); return row;
  });
  box.replaceChildren(...rows);
  if(empty) empty.hidden = cart.size>0;
  if(total) total.textContent = money(cartTotal());
  $$("[data-card-pay-total]").forEach(n=>{
    if(n.closest("[data-checkout-form]"))
      n.textContent=cart.size?money(cartTotal()):"";
  });
  if(note && cart.size) note.textContent = paypalUrl()
    ? "You will finish payment securely on PayPal. Your book is emailed to you after payment."
    : "Add a book to check out with PayPal.";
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

  /* ---- Promo gallery: 3 images, click thumb to switch, click main to zoom ---- */
  const gallery=el("div","promo-gallery");
  const frame=el("div","promo-frame");
  const main=document.createElement("img");
  main.className="promo-main"; main.alt=p.title+" — promotional image";
  main.loading="eager"; main.decoding="sync";
  const zoomHint=el("span","promo-zoom-hint","Tap to zoom");
  frame.append(main,zoomHint);
  const shots=[
    {src:p.cover||"hall-luxury-v15.webp",label:"The Cover",cls:""},
    {src:"hall-luxury-v15.webp",label:"The Salon",cls:"promo-salon"},
    {src:p.cover||"hall-luxury-v15.webp",label:"Cover Detail",cls:"promo-detail-shot"}
  ];
  const thumbs=el("div","promo-thumbs");
  const thumbBtns=shots.map((shot,i)=>{
    const b=el("button","promo-thumb"); b.type="button";
    b.setAttribute("aria-label","Show promotional image: "+shot.label);
    b.setAttribute("aria-pressed",String(i===0));
    const t=document.createElement("img"); t.src=shot.src; t.alt=""; t.loading="lazy";
    if(shot.cls) t.className=shot.cls;
    const tw=el("span","promo-thumb-imgwrap"); tw.append(t);
    b.append(tw,el("span","promo-thumb-label",shot.label));
    b.addEventListener("click",()=>{
      main.classList.remove("av-img-in"); void main.offsetWidth;
      main.src=shot.src;
      main.className="promo-main "+shot.cls+" av-img-in";
      frame.classList.remove("zoomed");
      thumbBtns.forEach((x,j)=>x.setAttribute("aria-pressed",String(j===i)));
    });
    thumbs.append(b); return b;
  });
  main.src=shots[0].src;
  frame.addEventListener("click",()=>frame.classList.toggle("zoomed"));
  gallery.append(frame,thumbs);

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
      ["Delivery","Instant download by email after payment"]]){
    const li=el("li"); li.append(el("strong","",k+": "),document.createTextNode(v));
    facts.append(li);
  }
  info.append(facts);
  info.append(el("p","detail-price",money(p.price)));
  const actions=el("div","detail-actions");
  const buy=el("button","btn btn-buy leather-buy","Buy Now"); buy.type="button";
  buy.setAttribute("aria-label","Buy "+p.title+" now with PayPal");
  buy.addEventListener("click",()=>buyNow(p));
  /* PayPal button + official card fields. They replace Buy Now only
     once really rendered; until then Buy Now is the fallback. */
  const payBox=el("div","paypal-box"); payBox.hidden=true;
  actions.append(buy,payBox); info.append(actions);
  renderPayPalCheckout(payBox,(opts)=>bookOrder(p,opts),()=>{
    buy.hidden=true;
    actions.classList.add("sdk-active");
  },{mode:"sheet",includeEmail:true});
  info.append(el("p","leather-note",
    "Secure PayPal payment · Delivered by email · PDF + ePub"));
  wrap.append(gallery,info); return wrap;
}
function openProduct(id){
  fitPcStage();
  const p=catalogue.get(id); if(!p) return;
  const modal=$("[data-product-modal]"), detail=$("[data-product-detail]");
  if(modal&&detail){
    detail.replaceChildren(detailNode(p));
    smoothShow(modal);
    pushOverlay("book");
    smoothShow($("[data-product-overlay]"));
    document.body.style.overflow="hidden";
    detail.querySelector(".leather-back")?.focus({preventScroll:true});
  } else {
    window.location.href="product.html?id="+encodeURIComponent(id);
  }
}
function closeProduct(){
  document.querySelector("[data-card-sheet]")?.remove();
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
  smoothShow(o); smoothShow(d); document.body.style.overflow="hidden";
  pushOverlay("cart");
  renderCartPayPal();
  if(cart.size) $("[data-paypal-box]")?._resetCardPayment?.();
  $("[data-close-cart]")?.focus();
}
/* SDK buttons inside the cart drawer, rendered once; the order is read
   live from the cart at click time. Fallback submit hides only after
   the official buttons really rendered. */
let cartPayPalRendered=false;
function renderCartPayPal(){
  if(cartPayPalRendered) return;
  const form=$("[data-checkout-form]"); if(!form) return;
  let box=form.querySelector("[data-paypal-box]");
  if(!box){
    box=el("div","paypal-box"); box.hidden=true;
    box.setAttribute("data-paypal-box","");
    form.append(box);
  }
  cartPayPalRendered=true;
  renderPayPalCheckout(box,()=>cartOrder(),()=>{
    const submit=$("[data-checkout]"); if(submit) submit.hidden=true;
  },{mode:"inline",includeEmail:false})
    .catch(()=>{ cartPayPalRendered=false; });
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
  contact:{eyebrow:"We Reply Personally",title:"Contact",mail:true,body:[
    "Questions about a book, your order, or delivery? Write to us — a real person from Avilton ACCC will answer.",
    "We reply within 24 hours on working days. Please include the email you used at checkout so we can find your order quickly."]},
  faq:{eyebrow:"Good To Know",title:"FAQ",body:[
    "How do I receive my book? After your PayPal payment is confirmed, your book is sent to your email — instant download, read anywhere.",
    "Which formats? Every book comes as PDF + ePub, readable on phone, tablet, computer and e-readers.",
    "How do I pay? Securely with PayPal, in euros (€). You never share card details with us.",
    "I paid but nothing arrived — check your spam folder first, then contact us and we will resend your book right away."]},
  refund:{eyebrow:"Clear And Fair",title:"Refund Policy",body:[
    "If your book was not delivered, or the file is faulty and we cannot fix or replace it, you receive a full refund.",
    "Contact us within 14 days of purchase with your checkout email and we will put it right — replacement first, refund if that fails.",
    "Because these are digital books delivered instantly, change-of-mind refunds are not available once the book has been delivered and accessed, except where the law requires otherwise."]},
  privacy:{eyebrow:"Your Data, Respected",title:"Privacy",body:[
    "We only use your email and order details to deliver your books and answer your messages. Nothing more.",
    "Payments are processed by PayPal; we never see or store your card details. We never sell your personal data.",
    "Want your details deleted? Email us and we will remove them, keeping only what tax law obliges us to retain."]},
  terms:{eyebrow:"The Fine Print, Briefly",title:"Terms",body:[
    "Avilton ACCC sells digital books (PDF + ePub) delivered by email after PayPal payment confirmation. Prices are shown in euros (€).",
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
  smoothShow(p); p.scrollTop=0;
  pushOverlay("panel");
  p.querySelector("[data-close-panel]")?.focus({preventScroll:true});
  return true;
}
function goTo(name){
  if(name==="home"){ requestCloseOverlays(); window.scrollTo({top:0}); return; }
  closeCart(); closeProduct();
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
  $$("[data-info]").forEach(b=>b.addEventListener("click",()=>openInfo(b.dataset.info)));
  $$("[data-open-cart]").forEach(b=>b.addEventListener("click",openCart));
  $("[data-close-cart]")?.addEventListener("click",requestCloseOverlays);
  $("[data-cart-overlay]")?.addEventListener("click",requestCloseOverlays);
  $("[data-close-product]")?.addEventListener("click",requestCloseOverlays);
  $("[data-product-overlay]")?.addEventListener("click",requestCloseOverlays);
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
  $$("[data-close-panel]").forEach(b=>b.addEventListener("click",requestCloseOverlays));
  document.addEventListener("keydown",(e)=>{
    if(e.key==="Escape") requestCloseOverlays();
  });
  try{
    const saved=localStorage.getItem("avilton-checkout-email");
    const email=$("[data-checkout-email]");
    if(saved&&email) email.value=saved;
  }catch{}
}


/* PC-size stage: 1600x900 composition scaled proportionally to fit any
   screen (phone included) with no cropping and no horizontal scroll. */
function fitPcStage(){
  const scale=Math.min(window.innerWidth/1600, window.innerHeight/900);
  document.documentElement.style.setProperty("--pc-scale", String(scale));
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
