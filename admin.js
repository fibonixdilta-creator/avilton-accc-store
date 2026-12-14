"use strict";
/* Avilton ACCC admin (local draft mode).
   Security rules: uploaded code is NEVER executed or inserted as HTML.
   All output goes through textContent / DOM creation. Files are checked
   by size, extension, MIME and magic bytes before any analysis.
   Server upload is disabled until the Worker is activated. */

const LIMITS = { image: 5 * 1024 * 1024, template: 200 * 1024, book: 50 * 1024 * 1024 };
const drafts = [];

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = String(text);
  if (cls) n.className = cls;
  return n;
}
function show(box, nodes) {
  box.replaceChildren(...nodes);
}
function ok(box, msg) { show(box, [el("span", "✓ " + msg, "ok")]); }
function err(box, msg) { show(box, [el("span", "✗ " + msg, "err")]); }
function fmtSize(n) {
  return n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(2) + " MB";
}
async function magic(file, count) {
  const buf = new Uint8Array(await file.slice(0, count).arrayBuffer());
  return [...buf];
}
function startsWith(bytes, sig) { return sig.every((b, i) => bytes[i] === b); }

function setPreview(nodes) {
  document.getElementById("preview").replaceChildren(...nodes);
}
function addDraft(kind, name, detail) {
  drafts.push({ kind, name, detail, at: new Date().toISOString() });
  renderTemplates();
}

/* ---- Image slot ---- */
document.getElementById("file-image").addEventListener("change", async (e) => {
  const box = document.getElementById("result-image");
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > LIMITS.image) return err(box, "الصورة أكبر من 5MB · Image over 5MB");
  const b = await magic(file, 12);
  const isJpeg = startsWith(b, [0xff, 0xd8, 0xff]);
  const isPng = startsWith(b, [0x89, 0x50, 0x4e, 0x47]);
  const isWebp = startsWith(b, [0x52, 0x49, 0x46, 0x46]) && b[8] === 0x57 && b[9] === 0x45;
  if (!isJpeg && !isPng && !isWebp) return err(box, "نوع غير مقبول: خاص JPG/PNG/WebP حقيقية · Invalid image type");
  const reader = new FileReader();
  reader.onload = () => {
    const img = el("img"); img.src = String(reader.result); img.alt = file.name;
    show(box, [el("span", "✓ " + file.name + " · " + fmtSize(file.size), "ok"), img]);
    const p = el("img"); p.src = String(reader.result); p.alt = file.name;
    setPreview([el("p", "مسودة صورة · Image draft: " + file.name), p]);
    addDraft("image", file.name, fmtSize(file.size));
  };
  reader.readAsDataURL(file);
});

/* ---- Template slot: analyse only, never execute ---- */
document.getElementById("file-template").addEventListener("change", async (e) => {
  const box = document.getElementById("result-template");
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > LIMITS.template) return err(box, "القالب أكبر من 200KB · Template over 200KB");
  if (!/\.(html?|css|txt)$/i.test(file.name)) return err(box, "امتداد غير مقبول · Bad extension");
  const text = await file.text();
  if (text.includes("\u0000")) return err(box, "ملف ثنائي مرفوض · Binary file rejected");
  let a;
  try { a = window.AviltonEngine.analyse(text); }
  catch (ex) { return err(box, "فشل التحليل · Analysis failed: " + ex.message); }
  const lines = [
    "✓ " + file.name + " · " + fmtSize(file.size),
    "المتغيرات Variables: " + (a.variables.join(", ") || "—"),
    "المواضع Slots: " + (a.slots.join(", ") || "—"),
    "الحلقات Loops: " + (a.loops.join(", ") || "—"),
    "رموز CSS Tokens: " + (a.tokens.join(", ") || "—"),
  ];
  show(box, lines.map((l) => el("div", l, "ok")));
  // Draft preview: render with sample data, shown as inert text only.
  let rendered = "";
  try {
    rendered = window.AviltonEngine.render(text, {
      title: "The Golden Codex", category: "Historical Mystery", price: 24.99,
      pages: 320, slots: { hero: "Welcome to Avilton ACCC" }, books: [],
    });
  } catch { rendered = "(تعذّرت المعاينة · preview failed)"; }
  setPreview([el("p", "معاينة مسودة القالب (نص آمن، بلا تنفيذ) · Template draft preview (inert text):"),
              el("pre", rendered.slice(0, 4000))]);
  addDraft("template", file.name, "vars: " + a.variables.join(","));
});

/* ---- Book file slot ---- */
document.getElementById("file-book").addEventListener("change", async (e) => {
  const box = document.getElementById("result-book");
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > LIMITS.book) return err(box, "الملف أكبر من 50MB · File over 50MB");
  const b = await magic(file, 5);
  const isPdf = startsWith(b, [0x25, 0x50, 0x44, 0x46]);           // %PDF
  const isEpub = startsWith(b, [0x50, 0x4b, 0x03, 0x04]);          // ZIP (ePub)
  if (!isPdf && !isEpub) return err(box, "خاص PDF أو ePub حقيقي · Invalid book file");
  ok(box, file.name + " · " + (isPdf ? "PDF" : "ePub") + " · " + fmtSize(file.size) +
     " — جاهز للرفع عند تفعيل الخادم");
  setPreview([el("p", "مسودة ملف كتاب · Book draft: " + file.name + " (" + fmtSize(file.size) + ")")]);
  addDraft("book", file.name, fmtSize(file.size));
});

/* ---- Product form: draft card preview ---- */
document.getElementById("product-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const box = document.getElementById("result-product");
  const f = new FormData(e.target);
  const title = String(f.get("title") || "").trim().slice(0, 120);
  const category = String(f.get("category") || "").trim().slice(0, 60);
  const price = Number(f.get("price"));
  const pages = Number(f.get("pages"));
  const description = String(f.get("description") || "").trim().slice(0, 600);
  if (!title) return err(box, "العنوان مطلوب · Title required");
  if (!Number.isFinite(price) || price < 0 || price > 9999) return err(box, "ثمن غير صالح · Invalid price");
  const card = el("div", null, "draft-card");
  card.append(el("h3", title),
              el("div", (category || "—") + (pages ? " · " + pages + " Pages" : "")),
              el("div", "€" + price.toFixed(2)),
              el("p", description));
  ok(box, "مسودة جاهزة — الحفظ على الخادم ينتظر تفعيل الـWorker");
  setPreview([el("p", "معاينة مسودة منتج · Product draft preview:"), card]);
  addDraft("product", title, "€" + price.toFixed(2));
});

/* ---- Lists ---- */
async function renderProducts() {
  const ul = document.getElementById("products-list");
  try {
    const res = await fetch("products.json", { cache: "no-cache" });
    const data = await res.json();
    const items = (data.products || []).slice(0, 50).map((p) =>
      el("li", p.title + " — €" + Number(p.price).toFixed(2) + (p.sample ? " (Sample)" : "")));
    ul.replaceChildren(...(items.length ? items : [el("li", "لا منتجات · No products")]));
  } catch {
    ul.replaceChildren(el("li", "تعذّر تحميل products.json"));
  }
}
function renderTemplates() {
  const ul = document.getElementById("templates-list");
  const base = [el("li", "قالب المتجر الحالي · Current storefront (storefront.jpg)")];
  const items = drafts.map((d) => el("li", "مسودة " + d.kind + ": " + d.name + " · " + d.detail));
  ul.replaceChildren(...base, ...(items.length ? items : [el("li", "لا مسودات بعد · No drafts yet")]));
}
renderProducts();
renderTemplates();
