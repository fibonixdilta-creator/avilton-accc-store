"use strict";
/* Avilton ACCC v65 — first navigation system (approved by Younes):
   separate pages, prefetch on touch/hover/idle, gentle fade on tap.
   Navigation ONLY; product filling lives in product-v65.js so the two
   can never break each other. Every step guarded. */
if ("serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
const prefetched = new Set();
const saveData = () => {
  const c = navigator.connection;
  return Boolean(c && (c.saveData || /^(slow-)?2g$/.test(c.effectiveType || "")));
};
function prefetch(href) {
  if (!href || prefetched.has(href) || saveData() || document.hidden) return;
  prefetched.add(href);
  const link = document.createElement("link");
  link.rel = "prefetch"; link.href = href;
  document.head.appendChild(link);
}
function internalLink(e) {
  const a = e.target.closest && e.target.closest("a[href]");
  return a && a.origin === location.origin ? a : null;
}
document.addEventListener("pointerover", e => { const a = internalLink(e); if (a) prefetch(a.href); }, { passive: true });
document.addEventListener("touchstart", e => { const a = internalLink(e); if (a) prefetch(a.href); }, { passive: true });
let navigating = false;
document.addEventListener("click", e => {
  const a = internalLink(e);
  if (!a || navigating || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target === "_blank" || a.hasAttribute("download")) return;
  if (a.pathname === location.pathname && a.hash) return;
  e.preventDefault();
  navigating = true;
  document.body.classList.add("leaving");
  setTimeout(() => { location.href = a.href; }, 150);
  setTimeout(() => { navigating = false; document.body.classList.remove("leaving"); }, 1200);
});
addEventListener("pageshow", () => { navigating = false; document.body.classList.remove("leaving"); });
addEventListener("load", () => {
  const warm = () => document.querySelectorAll("a[href]").forEach(a => {
    if (a.origin === location.origin && !a.pathname.includes("admin")) prefetch(a.href);
  });
  if ("requestIdleCallback" in window) setTimeout(() => requestIdleCallback(warm, { timeout: 2000 }), 2500);
  else setTimeout(warm, 2500);
});
