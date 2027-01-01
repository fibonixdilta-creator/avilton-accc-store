"use strict";
/* Avilton ACCC v73 — instant native navigation, pay untouched, clean history.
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

/* v73 — return from Whop lands at top; pay links are pure native anchors:
   no click handler, no toast, no interception, no delay. */
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
addEventListener("pageshow", () => {
  scrollTo(0, 0);
  document.querySelectorAll("a.pay.pressed").forEach(a => a.classList.remove("pressed"));
});
if (document.querySelector('a[href*="whop.com/checkout/"]')) {
  if ("requestIdleCallback" in window) requestIdleCallback(warmWhop, { timeout: 1200 });
  else setTimeout(warmWhop, 350);
}
