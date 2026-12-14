// Avilton ACCC — single place to configure checkout.
// Set paypalMeHandle to the real PayPal.Me handle (letters, numbers, - or _)
// when the owner approves going live. Empty = checkout stays disabled.
// No secrets belong in this file: it is public code.
window.AVILTON_CONFIG = Object.freeze({
  paypalMeHandle: "",
  currency: "EUR",
  storeName: "Avilton ACCC",
});
