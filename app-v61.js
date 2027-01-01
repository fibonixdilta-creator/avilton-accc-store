"use strict";
/* Avilton ACCC v61 — first navigation system (approved by Younes):
   separate pages, prefetch on touch/hover/idle, gentle fade on tap.
   Every step guarded so a failure can never block a tap. */
if ("serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
const prefetched = new Set();
const saveData = () => {
  const c = navigator.connection;
  return Boolean(c && (c.saveData || /^(slow-)?2g$/.test(c.effectiveType || "")));
};
function prefetch(href) {
  if (!href || prefetched.has(href) || saveData()) return;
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
/* product.html?id=... (also extensionless /product?id=...) fills the
   gallery layout per book. An unknown id must never sell the default
   book: it goes back to the collection instead. */
(function () {
  const root = document.querySelector("[data-product]");
  if (!root || !/(^|\/)product(\.html)?$/.test(location.pathname)) return;
  const id = new URLSearchParams(location.search).get("id") || "";
  const base = location.pathname.replace(/[^/]*$/, "");
  const fail = () => { location.replace(base + "books"); };
  const earlyCover = root.querySelector("[data-cover]");
  if (earlyCover && /^[a-z0-9-]+$/.test(id)) earlyCover.src = base + "book-" + id + "-v61.webp";
  fetch(base + "products.json", { credentials: "same-origin" })
    .then(r => { if (!r.ok) throw new Error("products"); return r.json(); })
    .then(data => {
      const list = data && Array.isArray(data.products) ? data.products : [];
      const p = list.find(x => x && x.id === id && x.price === 22 &&
        typeof x.title === "string" && typeof x.category === "string" &&
        typeof x.description === "string" && typeof x.language === "string" &&
        Number.isInteger(x.pages) && x.pages > 0 &&
        /^book-[a-z0-9-]+-v61\.webp$/.test(x.cover || "") &&
        Array.isArray(x.inside) && x.inside.every(t => typeof t === "string") &&
        /^https:\/\/whop\.com\/checkout\/plan_[A-Za-z0-9]+\/$/.test(x.checkout || ""));
      if (!p) return fail();
      document.title = p.title + " \u2014 Avilton ACCC";
      const set = (sel, txt) => { const el = root.querySelector(sel); if (el) el.textContent = txt; };
      set("[data-cat]", "\u25c6 " + p.category + " \u25c6");
      set("[data-title]", p.title);
      set("[data-desc]", p.description);
      const cover = root.querySelector("[data-cover]");
      if (cover) { cover.src = base + p.cover; cover.alt = p.title + " \u2014 by Avilton ACCC"; }
      const badges = root.querySelector("[data-badges]");
      if (badges) badges.replaceChildren(...[p.language, p.pages + " pages " + p.format].map(t => {
        const span = document.createElement("span"); span.textContent = t; return span;
      }));
      const ul = root.querySelector("[data-inside]");
      if (ul) ul.replaceChildren(...p.inside.map(t => {
        const li = document.createElement("li"); li.textContent = t; return li;
      }));
      root.classList.remove("pending");
      root.querySelectorAll("[data-buy]").forEach((a, i) => {
        a.href = p.checkout;
        a.setAttribute("aria-label",
          (i === 0 ? "Pay with card for " : "Pay for ") + p.title + " \u2014 $22");
      });
    })
    .catch(fail);
})();
