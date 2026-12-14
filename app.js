"use strict";
/* Avilton ACCC storefront.
   Security rules kept here: no eval, no innerHTML, every catalogue field is
   validated before use, all text reaches the page through textContent, cart
   prices always come from the catalogue (never from storage), and the only
   external destination allowed is a validated paypal.me handle. */

const CONFIG = (typeof window !== "undefined" && window.AVILTON_CONFIG) || {};
const CART_KEY = "avilton-cart-v1";
const MAX_CART_ITEMS = 20;
const THEMES = new Set(["gold", "bordeaux", "navy", "emerald", "sage"]);
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const HANDLE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

let catalogue = new Map();
let cart = []; // array of product ids, each at most once (digital books)

const $ = (selector) => document.querySelector(selector);
const money = (value) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(value);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/* ---------- catalogue validation ---------- */
function cleanText(value, maxLength) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > maxLength) return null;
  return text;
}

function validateProduct(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = cleanText(raw.id, 64);
  const title = cleanText(raw.title, 120);
  const author = cleanText(raw.author, 80);
  const description = cleanText(raw.description, 600);
  const format = cleanText(raw.format, 40);
  const language = cleanText(raw.language, 40);
  const category = cleanText(raw.category, 60) || "Digital Book";
  const theme = THEMES.has(raw.theme) ? raw.theme : "emerald";
  const price = raw.price;
  const pages = raw.pages;
  if (!id || !ID_PATTERN.test(id) || !title || !author || !description || !format || !language) return null;
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0 || price > 10000) return null;
  if (!Number.isInteger(pages) || pages <= 0 || pages > 100000) return null;
  return Object.freeze({
    id, title, author, category, description, format, language, theme, pages,
    price: Math.round(price * 100) / 100,
    sample: raw.sample === true,
  });
}

async function loadCatalogue() {
  const response = await fetch("products.json", { credentials: "same-origin" });
  if (!response.ok) throw new Error("catalogue unavailable");
  const data = await response.json();
  if (!data || !Array.isArray(data.products)) throw new Error("catalogue malformed");
  const map = new Map();
  for (const raw of data.products.slice(0, 200)) {
    const product = validateProduct(raw);
    if (product && !map.has(product.id)) map.set(product.id, product);
  }
  if (map.size === 0) throw new Error("catalogue empty");
  catalogue = map;
}

/* ---------- cart (ids only; prices re-read from catalogue) ---------- */
function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    const ids = [];
    for (const id of parsed) {
      if (typeof id === "string" && ID_PATTERN.test(id) && catalogue.has(id) && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
        if (ids.length >= MAX_CART_ITEMS) break;
      }
    }
    return ids;
  } catch {
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    /* storage unavailable: cart still works for this visit */
  }
}

function cartTotal() {
  return cart.reduce((sum, id) => sum + (catalogue.get(id)?.price ?? 0), 0);
}

function addToCart(id) {
  if (!catalogue.has(id)) return;
  if (!cart.includes(id) && cart.length < MAX_CART_ITEMS) {
    cart.push(id);
    saveCart();
  }
  renderCart();
  openCart();
}

function removeFromCart(id) {
  cart = cart.filter((item) => item !== id);
  saveCart();
  renderCart();
}

/* ---------- checkout ---------- */
function paypalUrl() {
  const handle = typeof CONFIG.paypalMeHandle === "string" ? CONFIG.paypalMeHandle.trim() : "";
  if (!HANDLE_PATTERN.test(handle)) return null;
  const total = cartTotal();
  if (!(total > 0)) return null;
  const url = new URL("https://paypal.me/" + encodeURIComponent(handle) + "/" + total.toFixed(2) + "EUR");
  if (url.protocol !== "https:" || url.hostname !== "paypal.me") return null;
  return url.href;
}

function checkout() {
  const url = paypalUrl();
  if (!url) return;
  window.open(url, "_blank", "noopener,noreferrer");
}

/* ---------- rendering (DOM + textContent only) ---------- */
function coverNode(product) {
  const cover = el("div", "cover cover-" + product.theme);
  cover.append(
    el("span", "cover-author", product.author),
    el("span", "cover-title", product.title),
    el("span", "cover-author", product.format)
  );
  return cover;
}

function productCard(product) {
  const card = el("article", "card");

  const link = el("a", "card-cover-link");
  link.href = "product.html?id=" + encodeURIComponent(product.id);
  link.setAttribute("aria-label", "View " + product.title);
  link.append(coverNode(product));
  card.append(link);

  if (product.sample) card.append(el("span", "sample-badge", "Sample"));
  card.append(el("h3", "card-title", product.title));
  card.append(el("p", "card-meta", product.category + " · " + product.pages + " Pages"));
  card.append(el("p", "card-desc", product.description));
  card.append(el("p", "card-price", money(product.price)));

  const actions = el("div", "card-actions");
  const view = el("a", "btn btn-primary", "View Book");
  view.href = "product.html?id=" + encodeURIComponent(product.id);
  const add = el("button", "btn btn-cart", "Add to Cart");
  add.type = "button";
  add.addEventListener("click", () => addToCart(product.id));
  actions.append(view, add);
  card.append(actions);
  return card;
}

function renderGrid(container, products) {
  if (!container) return;
  container.replaceChildren(...products.map(productCard));
}

function glassCard(product) {
  const card = el("article", "glass-card");
  const cover = el("a", "glass-cover cover-" + product.theme);
  cover.href = "product.html?id=" + encodeURIComponent(product.id);
  cover.setAttribute("aria-label", "View " + product.title);
  cover.append(
    el("span", "glass-cover-mark", "◆"),
    el("span", "glass-cover-title", product.title),
    el("span", "glass-cover-mark", "◆")
  );
  card.append(cover);
  if (product.sample) card.append(el("span", "glass-sample", "Sample"));
  card.append(el("h2", "", product.title));
  card.append(el("p", "glass-meta", product.category + " • " + product.pages + " Pages"));
  card.append(el("p", "glass-price", money(product.price)));
  const download = el("a", "btn-gold", "Download Now");
  download.href = "product.html?id=" + encodeURIComponent(product.id);
  download.setAttribute("aria-label", "Download " + product.title + " now");
  card.append(download);
  return card;
}

function renderHome() {
  const home = $("[data-home-cards]");
  if (home) home.replaceChildren(...[...catalogue.values()].slice(0, 4).map(glassCard));
  renderGrid($("[data-product-grid]"), [...catalogue.values()]);
}

function renderProduct() {
  const status = $("[data-status]");
  const detail = $("[data-product-detail]");
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id") || "";
  const product = ID_PATTERN.test(id) ? catalogue.get(id) : undefined;

  if (!product) {
    if (status) status.textContent = "This book was not found. Please choose from the collection.";
    renderGrid($("[data-related-grid]"), [...catalogue.values()]);
    return;
  }

  document.title = product.title + " — Avilton ACCC";
  if (status) status.textContent = "";
  detail.hidden = false;

  const coverWrap = el("div");
  coverWrap.append(coverNode(product));

  const info = el("div");
  if (product.sample) info.append(el("span", "sample-badge", "Sample — not yet for sale"));
  info.append(el("h1", "detail-title", product.title));
  info.append(el("p", "card-meta", "by " + product.author));
  const stars = el("p", "stars", "★★★★★");
  stars.setAttribute("aria-label", "Rated five stars");
  info.append(stars);
  info.append(el("p", "detail-desc", product.description));

  const facts = el("ul", "detail-facts");
  for (const [label, value] of [
    ["Category", product.category],
    ["Format", product.format],
    ["Pages", String(product.pages)],
    ["Language", product.language],
    ["Delivery", "By email after payment confirmation"],
  ]) {
    const item = el("li");
    item.append(el("strong", "", label + ": "), document.createTextNode(value));
    facts.append(item);
  }
  info.append(facts);
  info.append(el("p", "detail-price", money(product.price)));

  const actions = el("div", "detail-actions");
  const add = el("button", "btn btn-cart", "Add to Cart");
  add.type = "button";
  add.addEventListener("click", () => addToCart(product.id));
  const buy = el("button", "btn btn-buy", "Buy Now");
  buy.type = "button";
  buy.addEventListener("click", () => addToCart(product.id));
  actions.append(add, buy);
  info.append(actions);

  detail.replaceChildren(coverWrap, info);
  renderGrid(
    $("[data-related-grid]"),
    [...catalogue.values()].filter((item) => item.id !== product.id)
  );
}

function renderCart() {
  const count = $("[data-cart-count]");
  if (count) count.textContent = String(cart.length);

  const itemsBox = $("[data-cart-items]");
  const empty = $("[data-cart-empty]");
  const totalNode = $("[data-cart-total]");
  const checkoutButton = $("[data-checkout]");
  const note = $("[data-checkout-note]");
  if (!itemsBox || !empty || !totalNode || !checkoutButton || !note) return;

  const rows = cart.map((id) => {
    const product = catalogue.get(id);
    const row = el("div", "cart-item");
    row.append(el("div", "cart-thumb cover-" + product.theme));
    const info = el("div", "cart-item-info");
    info.append(el("p", "cart-item-title", product.title));
    info.append(el("p", "cart-item-price", money(product.price)));
    const remove = el("button", "remove-button", "Remove");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove " + product.title + " from cart");
    remove.addEventListener("click", () => removeFromCart(id));
    row.append(info, remove);
    return row;
  });
  itemsBox.replaceChildren(...rows);
  empty.hidden = cart.length > 0;
  totalNode.textContent = money(cartTotal());

  const url = paypalUrl();
  checkoutButton.disabled = !url;
  note.textContent = cart.length === 0
    ? ""
    : url
      ? "You will finish payment securely on PayPal."
      : "Checkout opens soon — sample catalogue, payment is not live yet.";
}

/* ---------- cart drawer ---------- */
let lastFocused = null;
function openCart() {
  const drawer = $("[data-cart-drawer]");
  const overlay = $("[data-cart-overlay]");
  if (!drawer || !overlay) return;
  lastFocused = document.activeElement;
  drawer.hidden = false;
  overlay.hidden = false;
  $("[data-close-cart]")?.focus();
}
function closeCart() {
  const drawer = $("[data-cart-drawer]");
  const overlay = $("[data-cart-overlay]");
  if (!drawer || !overlay) return;
  drawer.hidden = true;
  overlay.hidden = true;
  if (lastFocused && typeof lastFocused.focus === "function") lastFocused.focus();
}

function bindChrome() {
  document.querySelectorAll("[data-open-cart]").forEach((button) =>
    button.addEventListener("click", openCart)
  );
  $("[data-close-cart]")?.addEventListener("click", closeCart);
  $("[data-cart-overlay]")?.addEventListener("click", closeCart);
  $("[data-checkout]")?.addEventListener("click", checkout);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeCart();
  });
}

/* ---------- start ---------- */
async function start() {
  bindChrome();
  const status = $("[data-status]");
  try {
    await loadCatalogue();
  } catch {
    if (status) status.textContent = "The books could not be loaded. Please refresh the page.";
    return;
  }
  cart = loadCart();
  if (document.body.dataset.page === "product") {
    renderProduct();
  } else {
    if (status) status.textContent = "";
    renderHome();
  }
  renderCart();
}

start();
