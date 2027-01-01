"use strict";
/* Avilton ACCC v72 — instant native navigation, clean history.
   ROOT FIX (bounce-back): "Back to the Salon" used href="./" which PUSHED
   a new history entry (Home -> Product -> Home), so the browser Back
   button from home returned the customer to the product page and trapped
   exit. Now Back uses history.back() when the customer arrived from this
   store, restoring the original home entry (BFCache-instant); the href
   stays as fallback for direct/shared entry. Browser Back from home then
   truly exits. Pay buttons are never intercepted or delayed. */
if ("serviceWorker" in navigator) {
  addEventListener("load", () => {
    const reg = () => navigator.serviceWorker.register("sw.js").catch(() => {});
    if ("requestIdleCallback" in window) requestIdleCallback(reg, { timeout: 3000 });
    else setTimeout(reg, 1500);
  });
}
document.addEventListener("click", e => {
  const back = e.target.closest && e.target.closest("a.back");
  if (!back) return;
  let sameStore = false;
  try { sameStore = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (_) {}
  if (sameStore && history.length > 1) { e.preventDefault(); history.back(); }
});
const prefetched = new Set();
function prefetch(href) {
  const c = navigator.connection;
  if (!href || prefetched.has(href) || document.hidden) return;
  if (c && (c.saveData || /^(slow-)?2g$/.test(c.effectiveType || ""))) return;
  prefetched.add(href);
  const link = document.createElement("link");
  link.rel = "prefetch"; link.href = href;
  document.head.appendChild(link);
}
let whopWarmed = false;
function warmWhop() {
  if (whopWarmed) return; whopWarmed = true;
  const link = document.createElement("link");
  link.rel = "preconnect"; link.href = "https://whop.com";
  document.head.appendChild(link);
}
document.addEventListener("touchstart", e => {
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a) return;
  if (a.origin === location.origin) prefetch(a.href);
  else if (a.href.includes("whop.com/checkout/")) warmWhop();
}, { passive: true });
/* Pay buttons: immediate pressed feedback + connection warm on first
   intent, zero interception/delay of the actual navigation. */
document.addEventListener("pointerdown", e => {
  const a = e.target.closest && e.target.closest('a[href*="whop.com/checkout/"]');
  if (a) { a.classList.add("pressed"); warmWhop(); }
}, { passive: true });

/* v72 — return from Whop must land at the top, title whole; and a tap on
   a pay button shows "Opening secure checkout…" immediately WITHOUT
   intercepting or delaying the navigation itself. */
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
addEventListener("pageshow", () => {
  scrollTo(0, 0);
  document.querySelectorAll(".checkout-toast").forEach(t => t.remove());
  document.querySelectorAll("a.pay.opening").forEach(a => {
    a.classList.remove("opening"); a.removeAttribute("aria-busy");
  });
});
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest('a[href*="whop.com/checkout/"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  a.classList.add("opening"); a.setAttribute("aria-busy", "true");
  if (!document.querySelector(".checkout-toast")) {
    const t = document.createElement("div");
    t.className = "checkout-toast"; t.setAttribute("role", "status");
    t.textContent = "Opening secure checkout…";
    document.body.appendChild(t);
  }
});
