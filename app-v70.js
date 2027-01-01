"use strict";
/* Avilton ACCC v70 — instant native navigation.
   ROOT FIX for bounce-back/blocks: clicks are NEVER intercepted,
   delayed, faded, or locked. The browser navigates the instant the
   finger lifts; speculation-rules prerender (in the HTML head) makes
   the product page already rendered before the tap completes.
   Prefetch only on touch intent as a fallback for older browsers. */
if ("serviceWorker" in navigator) {
  addEventListener("load", () => {
    const reg = () => navigator.serviceWorker.register("sw.js").catch(() => {});
    if ("requestIdleCallback" in window) requestIdleCallback(reg, { timeout: 3000 });
    else setTimeout(reg, 1500);
  });
}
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
document.addEventListener("touchstart", e => {
  const a = e.target.closest && e.target.closest("a[href]");
  if (a && a.origin === location.origin) prefetch(a.href);
}, { passive: true });
/* Pay buttons: immediate pressed feedback, zero interception/delay. */
document.addEventListener("pointerdown", e => {
  const a = e.target.closest && e.target.closest('a[href*="whop.com/checkout/"]');
  if (a) a.classList.add("pressed");
}, { passive: true });
