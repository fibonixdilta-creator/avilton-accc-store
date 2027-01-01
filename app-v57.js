"use strict";
/* Avilton ACCC v57 — first navigation system (approved by Younes):
   separate pages, prefetch on touch/hover/idle, gentle fade on tap.
   Every step guarded so a failure can never block a tap. */
if ("serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
const prefetched = new Set();
function prefetch(href) {
  if (!href || prefetched.has(href)) return;
  prefetched.add(href);
  const link = document.createElement("link");
  link.rel = "prefetch"; link.href = href;
  document.head.appendChild(link);
}
function internalLink(e) {
  const a = e.target.closest && e.target.closest("a[href]");
  return a && a.origin === location.origin ? a : null;
}
document.addEventListener("pointerover", e => { const a = internalLink(e); if (a) prefetch(a.pathname); }, { passive: true });
document.addEventListener("touchstart", e => { const a = internalLink(e); if (a) prefetch(a.pathname); }, { passive: true });
document.addEventListener("click", e => {
  const a = internalLink(e);
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target === "_blank" || a.hasAttribute("download")) return;
  if (a.pathname === location.pathname && a.hash) return;
  e.preventDefault();
  document.body.classList.add("leaving");
  setTimeout(() => { location.href = a.href; }, 150);
});
addEventListener("pageshow", () => document.body.classList.remove("leaving"));
addEventListener("load", () => {
  const warm = () => document.querySelectorAll("a[href]").forEach(a => {
    if (a.origin === location.origin) prefetch(a.pathname);
  });
  if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 1200 });
  else setTimeout(warm, 400);
});
/* product.html?id=... swaps the gallery stage + pay links per book. */
(function () {
  const stage = document.querySelector("[data-stage]");
  if (!stage || !location.pathname.endsWith("product.html")) return;
  const id = new URLSearchParams(location.search).get("id") || "";
  fetch("products.json", { credentials: "same-origin" })
    .then(r => r.json())
    .then(data => {
      const p = data.products.find(x => x && x.id === id && x.price === 22 &&
        /^https:\/\/whop\.com\/checkout\/plan_[A-Za-z0-9]+\/$/.test(x.checkout || ""));
      if (!p) return;
      document.title = p.title + " \u2014 Avilton ACCC";
      const src = "product-" + p.id + "-v57.webp";
      stage.querySelectorAll("img").forEach(img => { img.src = src; });
      stage.querySelector(".frame>img").alt = p.title + " \u2014 by Avilton ACCC, $22 USD";
      stage.querySelectorAll("[data-buy]").forEach(a => {
        a.href = p.checkout;
        a.setAttribute("aria-label", "Pay for " + p.title + " \u2014 $22");
      });
    })
    .catch(() => {});
})();
