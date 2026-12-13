"use strict";
/* Register the offline service worker (external file: strict CSP, no inline). */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
