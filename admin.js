"use strict";
/* Avilton ACCC admin — isolated sections, local draft mode.
   أ store template · ب book layout · ج digital books · د payment ·
   هـ preview code→image. Each section owns its state, upload slot,
   analysis and preview; nothing leaks between sections.
   Security: uploaded code is NEVER executed or inserted as HTML; all
   output via textContent/DOM; files checked by size/extension/magic
   bytes. No secrets are accepted here. Server saving awaits the
   Worker secrets — this page saves nothing on the server. */

const LIMITS = { image: 5 * 1024 * 1024, template: 200 * 1024, book: 50 * 1024 * 1024, json: 64 * 1024 };
const sections = {
  template: { state: "empty" }, layout: { state: "empty" },
  books: { state: "empty" }, payment: { state: "ready" },
  preview: { state: "ready" }, health: { state: "unchecked" },
};

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = String(text);
  if (cls) n.className = cls;
  return n;
}
const byId = (id) => document.getElementById(id);
function setState(sectionId, key, label) {
  sections[key].state = label;
  const node = document.querySelector("#" + sectionId + " [data-state]");
  if (node) node.textContent = "الحالة: " + label;
}
function show(box, nodes) { box.replaceChildren(...nodes); }
function ok(box, msg) { show(box, [el("span", "✓ " + msg, "ok")]); }
function err(box, msg) { show(box, [el("span", "✗ " + msg, "err")]); }
function fmtSize(n) {
  return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(2) + " MB";
}
async function magic(file, count) {
  return [...new Uint8Array(await file.slice(0, count).arrayBuffer())];
}
const startsWith = (bytes, sig) => sig.every((b, i) => bytes[i] === b);
async function imageKind(file) {
  const b = await magic(file, 12);
  if (startsWith(b, [0xff, 0xd8, 0xff])) return "JPEG";
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47])) return "PNG";
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && b[8] === 0x57 && b[9] === 0x45) return "WebP";
  return null;
}
function analyseTemplate(text) { return window.AviltonEngine.analyse(text); }
function analysisLines(file, a) {
  return [
    "✓ " + file.name + " · " + fmtSize(file.size),
    "المتغيرات Variables: " + (a.variables.join(", ") || "—"),
    "المواضع Slots: " + (a.slots.join(", ") || "—"),
    "الحلقات Loops: " + (a.loops.join(", ") || "—"),
    "رموز CSS Tokens: " + (a.tokens.join(", ") || "—"),
  ].map((l) => el("div", l, "ok"));
}
async function readTemplateFile(file, box) {
  if (file.size > LIMITS.template) { err(box, "الملف أكبر من 200KB · Over 200KB"); return null; }
  if (!/\.(html?|css|txt)$/i.test(file.name)) { err(box, "امتداد غير مقبول · Bad extension"); return null; }
  const text = await file.text();
  if (text.includes("\u0000")) { err(box, "ملف ثنائي مرفوض · Binary rejected"); return null; }
  try { return { text, analysis: analyseTemplate(text) }; }
  catch (ex) { err(box, "فشل التحليل · Analysis failed: " + ex.message); return null; }
}

/* ---- أ: store template / design (image or template code) ---- */
byId("file-store-template").addEventListener("change", async (e) => {
  const box = byId("result-store-template"), preview = byId("preview-store-template");
  const file = e.target.files[0]; if (!file) return;
  if (/\.(html?|css|txt)$/i.test(file.name)) {
    const r = await readTemplateFile(file, box); if (!r) return;
    show(box, analysisLines(file, r.analysis));
    let rendered = "";
    try {
      rendered = window.AviltonEngine.render(r.text, {
        title: "Avilton ACCC", slots: { hero: "Luxury Digital Books", books: "" }, books: [],
      });
    } catch { rendered = "(تعذّرت المعاينة · preview failed)"; }
    preview.replaceChildren(
      el("p", "معاينة قالب المتجر (نص آمن، بلا تنفيذ) · Store template preview (inert):"),
      el("pre", rendered.slice(0, 4000)));
    setState("sec-template", "template", "مسودة قالب محللة · Template draft analysed");
    return;
  }
  if (file.size > LIMITS.image) return err(box, "الصورة أكبر من 5MB · Image over 5MB");
  const kind = await imageKind(file);
  if (!kind) return err(box, "خاص صورة JPG/PNG/WebP حقيقية أو قالب HTML/CSS · Invalid design file");
  const reader = new FileReader();
  reader.onload = () => {
    ok(box, file.name + " · " + kind + " · " + fmtSize(file.size));
    const img = el("img"); img.src = String(reader.result); img.alt = file.name;
    preview.replaceChildren(el("p", "مسودة تصميم المتجر · Store design draft: " + file.name), img);
    setState("sec-template", "template", "مسودة تصميم · Design draft");
  };
  reader.readAsDataURL(file);
});

/* ---- ب: book layout template ---- */
byId("file-book-layout").addEventListener("change", async (e) => {
  const box = byId("result-book-layout"), preview = byId("preview-book-layout");
  const file = e.target.files[0]; if (!file) return;
  const r = await readTemplateFile(file, box); if (!r) return;
  show(box, analysisLines(file, r.analysis));
  let rendered = "";
  try {
    rendered = window.AviltonEngine.render(r.text, {
      title: "The Golden Codex", category: "Historical Mystery", price: 24.99, pages: 320,
      slots: { books: "The Golden Codex — €24.99" },
      books: [{ title: "The Golden Codex", price: 24.99 }],
    });
  } catch { rendered = "(تعذّرت المعاينة · preview failed)"; }
  preview.replaceChildren(
    el("p", "معاينة مواضع الكتب (نص آمن، بلا تنفيذ) · Book layout preview (inert):"),
    el("pre", rendered.slice(0, 4000)));
  setState("sec-layout", "layout", "مسودة مواضع محللة · Layout draft analysed");
});

/* ---- ج: digital books (file + product draft) ---- */
byId("file-book").addEventListener("change", async (e) => {
  const box = byId("result-book");
  const file = e.target.files[0]; if (!file) return;
  if (file.size > LIMITS.book) return err(box, "الملف أكبر من 50MB · File over 50MB");
  const b = await magic(file, 5);
  const isPdf = startsWith(b, [0x25, 0x50, 0x44, 0x46]);
  const isEpub = startsWith(b, [0x50, 0x4b, 0x03, 0x04]);
  if (!isPdf && !isEpub) return err(box, "خاص PDF أو ePub حقيقي · Invalid book file");
  ok(box, file.name + " · " + (isPdf ? "PDF" : "ePub") + " · " + fmtSize(file.size) +
     " — جاهز للرفع عند ضبط الأسرار");
  byId("preview-books").replaceChildren(
    el("p", "مسودة ملف كتاب · Book file draft: " + file.name + " (" + fmtSize(file.size) + ")"));
  setState("sec-books", "books", "مسودة ملف كتاب · Book file draft");
});
byId("product-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const box = byId("result-product");
  const f = new FormData(e.target);
  const title = String(f.get("title") || "").trim().slice(0, 120);
  const category = String(f.get("category") || "").trim().slice(0, 60);
  const price = Number(f.get("price")), pages = Number(f.get("pages"));
  const description = String(f.get("description") || "").trim().slice(0, 600);
  if (!title) return err(box, "العنوان مطلوب · Title required");
  if (!Number.isFinite(price) || price < 0 || price > 9999) return err(box, "ثمن غير صالح · Invalid price");
  const card = el("div", null, "draft-card");
  card.append(el("h3", title),
    el("div", (category || "—") + (pages ? " · " + pages + " Pages" : "")),
    el("div", "€" + price.toFixed(2)), el("p", description));
  ok(box, "مسودة كتاب جاهزة — الحفظ على الخادم ينتظر الأسرار");
  byId("preview-books").replaceChildren(el("p", "معاينة مسودة كتاب · Book draft preview:"), card);
  setState("sec-books", "books", "مسودة كتاب · Book draft");
});
async function renderProducts() {
  const ul = byId("products-list");
  try {
    const res = await fetch("products.json", { cache: "no-cache" });
    const data = await res.json();
    const items = (data.products || []).slice(0, 50).map((p) =>
      el("li", p.title + " — €" + Number(p.price).toFixed(2) + (p.sample ? " (Sample)" : "")));
    ul.replaceChildren(...(items.length ? items : [el("li", "لا كتب · No books")]));
  } catch { ul.replaceChildren(el("li", "تعذّر تحميل products.json")); }
}
renderProducts();

/* ---- د: payment & connections (no secrets accepted) ---- */
const SECRET_KEY_RE = /(secret|password|passwd|token|api[_-]?key|private|credential)/i;
byId("file-payment").addEventListener("change", async (e) => {
  const box = byId("result-payment"), preview = byId("preview-payment");
  const file = e.target.files[0]; if (!file) return;
  if (file.size > LIMITS.json) return err(box, "الملف أكبر من 64KB · Over 64KB");
  let data;
  try { data = JSON.parse(await file.text()); }
  catch { return err(box, "JSON غير صالح · Invalid JSON"); }
  if (!data || typeof data !== "object" || Array.isArray(data))
    return err(box, "خاص كائن JSON · JSON object required");
  const keys = Object.keys(data).slice(0, 50);
  const secretKeys = keys.filter((k) => SECRET_KEY_RE.test(k));
  if (secretKeys.length)
    return err(box, "مرفوض: فيه مفاتيح سرية (" + secretKeys.join(", ") +
      ") — الأسرار تُضبط في الـWorker فقط · Secrets belong in the Worker only");
  const safe = keys.map((k) => k + " = " + String(data[k]).slice(0, 80));
  ok(box, file.name + " · " + keys.length + " إعدادًا بلا أسرار");
  preview.replaceChildren(el("p", "إعدادات دفع آمنة · Safe payment settings:"),
    el("pre", safe.join("\n") || "—"));
  setState("sec-payment", "payment", "إعدادات محلية جاهزة، الأسرار تنتظر الـWorker · Local settings ready, secrets await Worker");
});

/* ---- هـ: preview / code → image (local canvas) ---- */
async function loadBooks() {
  try {
    const res = await fetch("products.json", { cache: "no-cache" });
    const data = await res.json();
    return (data.products || []).slice(0, 4);
  } catch { return []; }
}
function drawStorefront(ctx, W, H, books) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#2a5240"); g.addColorStop(.55, "#1e4634"); g.addColorStop(1, "#33200f");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // shelves
  const spine = ["#5c1220", "#c9a437", "#1e4634", "#6e5316", "#33475e", "#3f5a3a"];
  for (const x0 of [0, W - 240]) {
    ctx.fillStyle = "#241407"; ctx.fillRect(x0, 90, 240, 470);
    for (let row = 0; row < 5; row++)
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = spine[(i + row) % spine.length];
        ctx.fillRect(x0 + 14 + i * 9.6, 108 + row * 92, 7.5, 72);
      }
  }
  // arched windows
  for (const cx of [470, W - 470]) {
    ctx.fillStyle = "#e9e4cd";
    ctx.beginPath();
    ctx.moveTo(cx - 62, 400); ctx.lineTo(cx - 62, 210);
    ctx.arc(cx, 210, 62, Math.PI, 0); ctx.lineTo(cx + 62, 400); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#2b1c0c"; ctx.lineWidth = 6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, 148); ctx.lineTo(cx, 400);
    ctx.moveTo(cx - 62, 290); ctx.lineTo(cx + 62, 290); ctx.stroke();
  }
  // header
  ctx.fillStyle = "#123524"; ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = "#d4af37"; ctx.fillRect(0, 64, W, 2);
  ctx.fillStyle = "#fff3d6"; ctx.font = "42px Georgia, serif"; ctx.textAlign = "left";
  ctx.fillText("Avilton ACCC", 88, 46);
  ctx.font = "22px Georgia, serif"; ctx.textAlign = "right"; ctx.fillStyle = "#ffe9b8";
  ctx.fillText("Home  •  Books  •  Categories  •  About  •  Cart", W - 88, 42);
  // centre title
  ctx.textAlign = "center"; ctx.fillStyle = "#fff6dd";
  ctx.font = "40px Georgia, serif"; ctx.fillText("Avilton ACCC", W / 2, 190);
  ctx.font = "30px Georgia, serif"; ctx.fillStyle = "#ffe9b8";
  ctx.fillText("· Luxury Digital Books ·", W / 2, 232);
  ctx.font = "23px Georgia, serif"; ctx.fillStyle = "#fff6dd";
  ctx.fillText("Instant Download, Read Anywhere", W / 2, 266);
  // book cards from data
  const themes = { emerald: "#123524", navy: "#12294d", sage: "#2e5c46", gold: "#161616", bordeaux: "#4d0d18" };
  const cw = 300, gap = 42, xStart = (W - (cw * 4 + gap * 3)) / 2, y = 300, ch = 300;
  books.forEach((b, i) => {
    const x = xStart + i * (cw + gap);
    ctx.fillStyle = "rgba(18,53,36,.88)";
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 22); ctx.fill();
    ctx.strokeStyle = "rgba(232,207,138,.8)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = themes[b.theme] || "#123524";
    ctx.fillRect(x + 105, y + 22, 90, 135);
    ctx.strokeStyle = "#d4af37"; ctx.strokeRect(x + 105, y + 22, 90, 135);
    ctx.fillStyle = "#fff6dd"; ctx.font = "19px Georgia, serif";
    wrapText(ctx, String(b.title || ""), x + cw / 2, y + 66, 84, 23);
    ctx.font = "bold 25px Georgia, serif"; ctx.fillStyle = "#fff3d6";
    ctx.fillText(String(b.title || ""), x + cw / 2, y + 192);
    ctx.font = "18px Georgia, serif"; ctx.fillStyle = "#f3e7c8";
    ctx.fillText(String(b.category || "") + " • " + String(b.pages || "") + " Pages", x + cw / 2, y + 220);
    ctx.font = "bold 26px Georgia, serif"; ctx.fillStyle = "#fff6dd";
    ctx.fillText("€" + Number(b.price || 0).toFixed(2), x + cw / 2, y + 252);
    goldButton(ctx, x + cw / 2, y + 272, 190, 34, "Download Now", 19);
  });
  goldButton(ctx, W / 2, H - 34, 330, 42, "Shop Now", 25);
}
function goldButton(ctx, cx, cy, w, h, label, fontSize) {
  const g = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  g.addColorStop(0, "#f6dd8f"); g.addColorStop(.55, "#d4af37"); g.addColorStop(1, "#b8912a");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fill();
  ctx.fillStyle = "#3a2c05"; ctx.font = "bold " + fontSize + "px Georgia, serif";
  ctx.textAlign = "center"; ctx.fillText(label, cx, cy + fontSize / 3);
}
function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(/\s+/); let line = "", yy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, yy); line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, yy);
}
byId("btn-render").addEventListener("click", async () => {
  const canvas = byId("preview-canvas"), box = byId("result-preview");
  const books = await loadBooks();
  drawStorefront(canvas.getContext("2d"), canvas.width, canvas.height, books);
  const link = byId("btn-download-png");
  link.href = canvas.toDataURL("image/png");
  link.hidden = false;
  ok(box, "تحول الكود إلى صورة محليًا · Rendered locally (" + books.length + " كتب)");
  setState("sec-preview", "preview", "صورة جاهزة للتنزيل · Image ready");
});
byId("btn-render").click();

/* ---------- server health ---------- */
const WORKER_URL = "https://avilton-accc-api.fibonixdilta.workers.dev";
byId("btn-health").addEventListener("click", async () => {
  const box = byId("result-health"), list = byId("health-sections");
  list.textContent = "";
  box.textContent = "جارٍ الفحص… · Checking…";
  let status = null, detail = "";
  for (const path of ["/api/health", "/"]) {
    try {
      const r = await fetch(WORKER_URL + path, { credentials: "omit" });
      status = r.status;
      detail = (await r.text()).slice(0, 300);
      if (r.ok || path === "/") break;
    } catch (e) { detail = String(e && e.message || e); }
  }
  const alive = status !== null;
  box.textContent = alive
    ? "السيرفر يرد · Server responding (HTTP " + status + ") " + detail
    : "السيرفر لا يرد · Server unreachable: " + detail;
  setState("sec-health", "health",
    alive ? "السيرفر حي · Server alive" : "السيرفر لا يرد · Unreachable");
  for (const sec of document.querySelectorAll("main .section")) {
    const li = document.createElement("li");
    const title = sec.querySelector("h2")?.textContent.trim() || sec.id;
    const state = sec.querySelector("[data-state]")?.textContent.trim() || "";
    li.textContent = title + " — " + state;
    list.append(li);
  }
});
