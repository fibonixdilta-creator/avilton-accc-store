// Avilton ACCC — checkout configuration.
// Card payment is handled by Whop: each book links to its own Whop
// checkout page with secure hosted card checkout.
window.AVILTON_CONFIG = Object.freeze({
  whopLinks: Object.freeze({
    "the-golden-codex": "https://whop.com/checkout/plan_Eh1zyLsK7ThtS/",
    "nocturne-and-light": "https://whop.com/checkout/plan_O5X3YzItP7IRD/",
    "verdant-principles": "https://whop.com/checkout/plan_jYTLEyNleDisx/",
    "modern-elegance": "https://whop.com/checkout/plan_jE5zOXMKWQeyu/",
  }),
  currency: "EUR",
  storeName: "Avilton ACCC",
});
