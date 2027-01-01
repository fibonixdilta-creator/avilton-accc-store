"use strict";
/* Avilton ACCC v66 product fill ONLY (product.html?id=...). */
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
  if (earlyCover && /^[a-z0-9-]+$/.test(id)) earlyCover.src = base + "book-" + id + "-v66.webp";
  fetch(base + "products.json", { credentials: "same-origin" })
    .then(r => { if (!r.ok) throw new Error("products"); return r.json(); })
    .then(data => {
      const list = data && Array.isArray(data.products) ? data.products : [];
      const p = list.find(x => x && x.id === id && x.price === 22 &&
        typeof x.title === "string" && typeof x.category === "string" &&
        typeof x.description === "string" && typeof x.language === "string" &&
        Number.isInteger(x.pages) && x.pages > 0 &&
        /^book-[a-z0-9-]+-v66\.webp$/.test(x.cover || "") &&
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
