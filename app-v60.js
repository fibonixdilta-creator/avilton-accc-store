"use strict";
/* Avilton ACCC v60 — first navigation system (approved by Younes):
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
document.addEventListener("pointerover", e => { const a = internalLink(e); if (a) prefetch(a.href); }, { passive: true });
document.addEventListener("touchstart", e => { const a = internalLink(e); if (a) prefetch(a.href); }, { passive: true });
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
    if (a.origin === location.origin) prefetch(a.href);
  });
  if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 1200 });
  else setTimeout(warm, 400);
});
/* product.html?id=... fills the real gallery layout per book. */
(function () {
  const root = document.querySelector("[data-product]");
  if (!root || !location.pathname.endsWith("product.html")) return;
  const id = new URLSearchParams(location.search).get("id") || "";
  fetch("products.json", { credentials: "same-origin" })
    .then(r => { if (!r.ok) throw new Error("products"); return r.json(); })
    .then(data => {
      const p = data.products.find(x => x && x.id === id && x.price === 22 &&
        /^https:\/\/whop\.com\/checkout\/plan_[A-Za-z0-9]+\/$/.test(x.checkout || ""));
      if (!p) return;
      document.title = p.title + " \u2014 Avilton ACCC";
      const set = (sel, txt) => { const el = root.querySelector(sel); if (el) el.textContent = txt; };
      set("[data-cat]", "\u25c6 " + p.category + " \u25c6");
      set("[data-title]", p.title);
      set("[data-desc]", p.description);
      const cover = root.querySelector("[data-cover]");
      if (cover) { cover.src = p.cover; cover.alt = p.title + " \u2014 by Avilton ACCC"; }
      const badges = root.querySelector("[data-badges]");
      if (badges) badges.replaceChildren(...[p.language, p.pages + " pages " + p.format].map(t => {
        const span = document.createElement("span"); span.textContent = t; return span;
      }));
      const ul = root.querySelector("[data-inside]");
      if (ul && Array.isArray(p.inside)) ul.replaceChildren(...p.inside.map(t => {
        const li = document.createElement("li"); li.textContent = t; return li;
      }));
      root.querySelectorAll("[data-buy]").forEach(a => {
        a.href = p.checkout;
        a.setAttribute("aria-label", "Pay for " + p.title + " \u2014 $22");
      });
    })
    .catch(() => {});
})();
