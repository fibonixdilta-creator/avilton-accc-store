"use strict";
/* Avilton ACCC v56 — clean strong code.
   First navigation system (the one Younes approved): separate pages,
   prefetch on touch/hover/idle, gentle fade-out on tap, stage-in on
   arrival. Every step guarded so a failure can never block a tap. */
if ("serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
const prefetched = new Set();
function prefetch(href) {
  if (!href || prefetched.has(href)) return;
  prefetched.add(href);
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = href;
  document.head.appendChild(link);
}
function internalLink(event) {
  const a = event.target.closest && event.target.closest("a[href]");
  return a && a.origin === location.origin ? a : null;
}
document.addEventListener("pointerover", e => { const a = internalLink(e); if (a) prefetch(a.pathname); }, { passive: true });
document.addEventListener("touchstart", e => { const a = internalLink(e); if (a) prefetch(a.pathname); }, { passive: true });
/* Fade-out on tap, then navigate. Modified clicks, new tabs, downloads,
   same-page anchors and external (Whop) links are never touched. */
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
/* Warm every internal page while idle so taps answer instantly. */
addEventListener("load", () => {
  const warm = () => document.querySelectorAll("a[href]").forEach(a => {
    if (a.origin === location.origin) prefetch(a.pathname);
  });
  if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 1200 });
  else setTimeout(warm, 400);
});
/* Dynamic product page (product.html?id=...) — static fallback stays
   untouched if anything is missing or invalid. */
const COVER_RE = /^book-[a-z0-9-]+-v(?:44|45)\.webp$/;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function renderDynamic() {
  const info = document.querySelector("[data-info]");
  if (!info || !location.pathname.endsWith("product.html")) return;
  const id = new URLSearchParams(location.search).get("id") || "";
  if (!id) return;
  try {
    const data = await (await fetch("products.json", { credentials: "same-origin" })).json();
    const p = data.products.find(x => x && x.id === id && COVER_RE.test(x.cover || "") &&
      /^https:\/\/whop\.com\/checkout\/plan_[A-Za-z0-9]+\/$/.test(x.checkout || "") && x.price === 22);
    if (!p) return;
    document.title = p.title + " \u2014 Avilton ACCC";
    const cover = document.querySelector("[data-cover]");
    if (cover) { cover.src = p.cover; cover.alt = p.title + " \u2014 official cover"; }
    document.querySelectorAll("[data-buy]").forEach(buy => {
      buy.href = p.checkout;
      buy.setAttribute("aria-label", "Pay for " + p.title + " \u2014 $22");
    });
    const ages = p.id === "100-screen-free-learning-activities-for-kids" ? '<span class="chip">Ages 4\u20137</span>' : "";
    const inside = Array.isArray(p.inside) ? p.inside : [];
    const insideEl = document.querySelector("[data-inside]");
    if (insideEl && inside.length) insideEl.innerHTML = inside.map(i => "<li>" + esc(i) + "</li>").join("");
    info.innerHTML =
      '<div class="eyebrow">\u25c6 ' + esc(p.category) + ' \u25c6</div>' +
      '<h1 class="ptitle' + (p.title.length > 34 ? " long" : "") + '">' + esc(p.title) + '</h1>' +
      '<div class="by">by Avilton ACCC</div>' +
      '<div class="chips"><span class="chip">English</span>' + ages +
      '<span class="chip">40 pages PDF</span><span class="chip">' + esc(p.category) + '</span></div>' +
      '<p class="desc">' + esc(p.description) + '</p>';
  } catch (e) { /* static fallback stays */ }
}
renderDynamic();
