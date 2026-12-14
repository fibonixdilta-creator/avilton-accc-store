// Avilton ACCC — single place to configure checkout.
// PayPal Checkout SDK (PayPal login + Debit/Credit Card buttons) activates
// as soon as the public Client ID of the PayPal Live app "Avilton ACCC" is
// pasted below. A Client ID is public, not a secret. While it is empty the
// store keeps the fallback checkout to PayPal's official page for the
// business email below, so nothing breaks.
window.AVILTON_CONFIG = Object.freeze({
  paypalClientId: "BAAJDO1A6Z6RmrjQEyDIpbNwLLUiyVuA_lPzRXCqP0K3gWGw7xDgr2Ym2f9QOByDpQMdy7hPb93vxWzLH4",
  paypalBusinessEmail: "fibonixdilta@gmail.com",
  currency: "EUR",
  storeName: "Avilton ACCC",
});
