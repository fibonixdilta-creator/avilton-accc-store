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
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50) return "WebP";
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
  const file = e.target.files[0]; if (!file || file.size === 0) return err(box, "ملف فارغ · Empty file");
  if (/\.(html?|css|txt)$/i.test(file.name)) {
    const r = await readTemplateFile(file, box); if (!r) return;
    show(box, analysisLines(file, r.analysis));
    let rendered = "";
    try {
      rendered = window.AviltonEngine.render(r.text, {
        title: "Avilton ACCC", slots: { hero: "Practical Digital Books", books: "" }, books: [],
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
  reader.onerror = () => err(box, "تعذّرت قراءة الصورة · Image read failed");
  reader.readAsDataURL(file);
});

/* ---- ب: book layout template ---- */
byId("file-book-layout").addEventListener("change", async (e) => {
  const box = byId("result-book-layout"), preview = byId("preview-book-layout");
  const file = e.target.files[0]; if (!file || file.size === 0) return err(box, "ملف فارغ · Empty file");
  const r = await readTemplateFile(file, box); if (!r) return;
  show(box, analysisLines(file, r.analysis));
  let rendered = "";
  try {
    rendered = window.AviltonEngine.render(r.text, {
      title: "The 90-Day Digital Skill Plan", category: "Digital Skills", price: 22, pages: 40,
      slots: { books: "The 90-Day Digital Skill Plan — $22.00" },
      books: [{ title: "The 90-Day Digital Skill Plan", price: 22 }],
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
  const file = e.target.files[0]; if (!file || file.size === 0) return err(box, "ملف فارغ · Empty file");
  if (file.size > LIMITS.book) return err(box, "الملف أكبر من 50MB · File over 50MB");
  const b = await magic(file, 5);
  const tail = new TextDecoder().decode(await file.slice(Math.max(0, file.size - 2048)).arrayBuffer());
  const headText = new TextDecoder().decode(await file.slice(0, 4096).arrayBuffer());
  const isPdf = startsWith(b, [0x25, 0x50, 0x44, 0x46]) && tail.includes("%%EOF");
  const isEpub = startsWith(b, [0x50, 0x4b, 0x03, 0x04]) && headText.includes("application/epub+zip");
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
  if (pages && (!Number.isInteger(pages) || pages < 1 || pages > 100000)) return err(box, "عدد صفحات غير صالح · Invalid pages");
  if (!Number.isFinite(price) || price <= 0 || price > 9999) return err(box, "ثمن غير صالح · Invalid price");
  const card = el("div", null, "draft-card");
  card.append(el("h3", title),
    el("div", (category || "—") + (pages ? " · " + pages + " Pages" : "")),
    el("div", "$" + price.toFixed(2)), el("p", description));
  ok(box, "مسودة كتاب جاهزة — الحفظ على الخادم ينتظر الأسرار");
  byId("preview-books").replaceChildren(el("p", "معاينة مسودة كتاب · Book draft preview:"), card);
  setState("sec-books", "books", "مسودة كتاب · Book draft");
});
async function renderProducts() {
  const ul = byId("products-list");
  try {
    const res = await fetch("products.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("products");
    const data = await res.json();
    const items = (Array.isArray(data.products) ? data.products : [])
      .filter((p) => p && typeof p.title === "string" && Number(p.price) > 0 && Number(p.price) <= 9999)
      .slice(0, 50).map((p) =>
      el("li", p.title + " — $" + Number(p.price).toFixed(2) + (p.sample ? " (Sample)" : "")));
    ul.replaceChildren(...(items.length ? items : [el("li", "لا كتب · No books")]));
  } catch { ul.replaceChildren(el("li", "تعذّر تحميل products.json")); }
}
renderProducts();

/* ---- د: payment & connections (no secrets accepted) ---- */
const SECRET_KEY_RE = /(secret|password|passwd|token|api[_-]?key|private|credential|auth|bearer|session|cookie|whop|supabase|service[_-]?role)/i;
byId("file-payment").addEventListener("change", async (e) => {
  const box = byId("result-payment"), preview = byId("preview-payment");
  const file = e.target.files[0]; if (!file || file.size === 0) return err(box, "ملف فارغ · Empty file");
  if (file.size > LIMITS.json) return err(box, "الملف أكبر من 64KB · Over 64KB");
  let data;
  try { data = JSON.parse(await file.text()); }
  catch { return err(box, "JSON غير صالح · Invalid JSON"); }
  if (!data || typeof data !== "object" || Array.isArray(data))
    return err(box, "خاص كائن JSON · JSON object required");
  const keys = Object.keys(data).slice(0, 50);
  const secretKeys = [];
  const stack = [[data, ""]];
  let scanned = 0;
  while (stack.length && scanned < 5000) {
    const [v, path] = stack.pop();
    if (!v || typeof v !== "object") continue;
    for (const [k, val] of Object.entries(v)) {
      scanned++;
      if (SECRET_KEY_RE.test(k) || (typeof val === "string" &&
          /^(sk-|whop_|sbp_|ghp_|github_pat_|AKIA|xox[baprs]-|-----BEGIN|eyJ[A-Za-z0-9_-]{20,})/.test(val)))
        secretKeys.push(path + k);
      if (val && typeof val === "object") stack.push([val, path + k + "."]);
    }
  }
  if (secretKeys.length)
    return err(box, "مرفوض: فيه مفاتيح سرية (" + secretKeys.join(", ") +
      ") — الأسرار تُضبط في الـWorker فقط · Secrets belong in the Worker only");
  const safe = keys.map((k) => k + " = [hidden]");
  ok(box, file.name + " · " + keys.length + " إعدادًا بلا أسرار");
  preview.replaceChildren(el("p", "إعدادات دفع آمنة · Safe payment settings:"),
    el("pre", safe.join("\n") || "—"));
  setState("sec-payment", "payment", "إعدادات محلية جاهزة، الأسرار تنتظر الـWorker · Local settings ready, secrets await Worker");
});

/* ---- هـ: preview / code → image (local canvas) ---- */
async function loadBooks() {
  try {
    const res = await fetch("products.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("products");
    const data = await res.json();
    return (Array.isArray(data.products) ? data.products : [])
      .filter((p) => p && typeof p.title === "string").slice(0, 5);
  } catch { return []; }
}
function drawStorefront(ctx, W, H, books) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#faf2dc"); g.addColorStop(1, "#f3e7c6");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // natural side foliage bands
  for (const x0 of [0, W - 70]) {
    const fg = ctx.createLinearGradient(x0, 0, x0 + 70, 0);
    fg.addColorStop(0, "#5d7a3a"); fg.addColorStop(1, "rgba(93,122,58,0)");
    ctx.fillStyle = fg; ctx.fillRect(x0, 0, 70, H);
  }
  ctx.strokeStyle = "rgba(185,151,91,.9)"; ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.textAlign = "left"; ctx.fillStyle = "#17452e";
  ctx.font = "bold 30px Georgia, serif"; ctx.fillText("Avilton ACCC", 96, 58);
  ctx.textAlign = "right"; ctx.font = "24px Georgia, serif";
  ctx.fillText("Home   Books   About", W - 96, 58);
  ctx.textAlign = "center";
  ctx.font = "64px Georgia, serif"; ctx.fillText("Avilton ACCC", W / 2, 140);
  ctx.font = "30px Georgia, serif"; ctx.fillStyle = "#5d6b55";
  ctx.fillText("— Practical Digital Books —", W / 2, 186);
  const cw = 252, gap = 34, xStart = (W - (cw * 5 + gap * 4)) / 2, y = 224, ch = 330;
  books.forEach((b, i) => {
    const x = xStart + i * (cw + gap);
    ctx.fillStyle = "#fdf6e0";
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, cw, ch, 20); else ctx.rect(x, y, cw, ch); ctx.fill();
    ctx.strokeStyle = "rgba(185,151,91,.95)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#17452e"; ctx.font = "bold 21px Georgia, serif";
    wrapText(ctx, String(b.title || ""), x + cw / 2, y + 52, cw - 36, 27);
    ctx.font = "18px Georgia, serif"; ctx.fillStyle = "#5d6b55";
    ctx.fillText([b.category, b.pages ? b.pages + " Pages" : "", "PDF"].filter(Boolean).join(" • "), x + cw / 2, y + 196);
    ctx.fillStyle = "#17452e"; ctx.font = "bold 40px Georgia, serif";
    ctx.fillText(Number(b.price) > 0 ? "$" + Number(b.price).toFixed(2) : "—", x + cw / 2, y + 256);
    ctx.font = "bold 20px Arial, sans-serif";
    ctx.fillText("BUY NOW", x + cw / 2, y + 292);
  });
  ctx.font = "20px Arial, sans-serif"; ctx.fillStyle = "#4c5a45";
  ctx.fillText("A V I L T O N   A C C C   •   P R A C T I C A L   A C T I O N   S E R I E S", W / 2, H - 42);
}
function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(/\s+/); let line = "", yy = y;
  for (const word of words) {
    if (ctx.measureText(word).width > maxWidth) {
      if (line) { ctx.fillText(line, cx, yy); yy += lineHeight; line = ""; }
      let chunk = "";
      for (const ch of word) {
        if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
          ctx.fillText(chunk, cx, yy); yy += lineHeight; chunk = ch;
        } else chunk += ch;
      }
      line = chunk; continue;
    }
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
  const ctx = canvas.getContext && canvas.getContext("2d");
  if (!ctx) return err(box, "Canvas غير متاح · Canvas unavailable");
  drawStorefront(ctx, canvas.width, canvas.height, books);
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
      const r = await fetch(WORKER_URL + path, { credentials: "omit", signal: AbortSignal.timeout(8000) });
      status = r.status;
      detail = (await r.text()).slice(0, 300);
      if (r.ok || path === "/") break;
    } catch (e) { detail = String(e && e.message || e); }
  }
  const alive = status !== null && status >= 200 && status < 400;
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
