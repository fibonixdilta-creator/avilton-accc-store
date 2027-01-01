/* Copy of template-engine/engine.js adapted for the browser (window.AviltonEngine). */
"use strict";
/* Avilton template engine: analyse an HTML/CSS template, extract its
   variables and slots, and render it safely with product data.
   Syntax: {{title}} escaped text, {{price:money}} formatted,
   {{#each books}}...{{/each}} loops, {{slot:hero}} named positions. */

const VAR_RE = /\{\{\s*([#\/]?)([a-zA-Z][\w.-]*)(?::([a-zA-Z]+))?\s*\}\}/g;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function analyse(source) {
  if (typeof source !== "string" || source.length > 200_000) {
    throw new TypeError("template must be a string under 200KB");
  }
  const variables = new Set(), slots = new Set(), loops = new Set();
  for (const m of source.matchAll(/\{\{#each\s+([\w.]+)\}\}/g)) {
    loops.add(m[1]); variables.add(m[1].split(".")[0]);
  }
  for (const m of source.matchAll(VAR_RE)) {
    const [, sigil, name, kind] = m;
    if (name === "slot") { if (kind) slots.add(kind); continue; }
    if (sigil === "#") loops.add(name.replace(/^each\s+/, ""));
    else if (!sigil && name !== "each") variables.add(name.split(".")[0]);
  }
  // CSS custom properties are design tokens worth reusing.
  const tokens = [...source.matchAll(/--([a-zA-Z][\w-]*)\s*:/g)].map((m) => m[1]);
  return {
    variables: [...variables].sort(),
    slots: [...slots].sort(),
    loops: [...loops].sort(),
    tokens: [...new Set(tokens)].sort(),
  };
}

function lookup(data, path) {
  return path.split(".").reduce((acc, key) =>
    acc && typeof acc === "object" && !["__proto__", "constructor", "prototype"].includes(key)
      ? acc[key] : undefined, data);
}

function format(value, kind) {
  if (kind === "money") {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? "$" + n.toFixed(2) : "";
  }
  return escapeHtml(value);
}

function render(source, data = {}) {
  analyse(source); // validates size/type
  let out = source.replace(
    /\{\{#each\s+([\w.]+)\}\}([\s\S]*?)\{\{\/each\}\}/g,
    (_, path, body) => {
      const items = lookup(data, path);
      if (!Array.isArray(items)) return "";
      return items.slice(0, 100).map((item) =>
        body.replace(VAR_RE, (m, sigil, name, kind) =>
          sigil ? m : format(name === "this" ? item : lookup(item, name), kind))
      ).join("");
    });
  out = out.replace(VAR_RE, (m, sigil, name, kind) => {
    if (sigil) return "";
    if (name === "slot") return kind ? escapeHtml(lookup(data, "slots." + kind) ?? "") : "";
    return format(lookup(data, name), kind);
  });
  return out;
}

/* Turn a finished design + product data into a reusable template:
   known product values become variables, so the design can be re-rendered
   for any book. Longest values first to avoid partial clobbering. */
function templatize(design, product) {
  let out = String(design);
  if (out.length > 200_000) throw new TypeError("template must be a string under 200KB");
  const entries = Object.entries(product || {})
    .filter(([, v]) => typeof v === "string" && v.length >= 3)
    .sort((a, b) => b[1].length - a[1].length);
  for (const [key, value] of entries) out = out.split(value).join("{{" + key + "}}");
  return { template: out, analysis: analyse(out) };
}

window.AviltonEngine = Object.freeze({ analyse, render, templatize, escapeHtml });
