"use strict";
/* Register the service worker bypassing HTTP cache, force an update check,
   and reload once when a new worker takes control so no phone stays stuck
   on an old cached version. */
if ("serviceWorker" in navigator) {
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    try {
      if (sessionStorage.getItem("avilton-sw-v26")) return;
      sessionStorage.setItem("avilton-sw-v26", "1");
    } catch (e) { /* private mode: still reload once via flag */ }
    reloading = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update())
      .catch(() => {});
  });
}
