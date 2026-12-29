(function () {
  var DISMISS_KEY = "durbar_install_dismissed";
  var DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
  var deferred = null;

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/firebase-messaging-sw.js").catch(function (err) {
        console.warn("Service worker failed", err);
      });
    });
  }

  function installed() {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }

  function isIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function dismissedRecently() {
    try {
      var at = parseInt(localStorage.getItem(DISMISS_KEY), 10);
      return !!at && Date.now() - at < DISMISS_MS;
    } catch (e) {
      return false;
    }
  }

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch (e) {}
    hide();
  }

  function hide() {
    var box = document.getElementById("installBar");
    if (box) box.remove();
  }

  function button(label, className, onClick) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    return btn;
  }

  function injectStyle() {
    if (document.getElementById("installStyle")) return;
    var style = document.createElement("style");
    style.id = "installStyle";
    style.textContent =
      "#installBar{position:fixed;left:12px;right:12px;bottom:calc(96px + env(safe-area-inset-bottom));max-width:420px;margin:0 auto;z-index:99998;" +
      "display:flex;align-items:center;gap:10px;padding:12px 14px;background:#fff;color:#0c1f4a;border:1.5px solid #d3dff5;border-radius:18px;" +
      "box-shadow:0 8px 28px rgba(12,31,74,.2);font:500 14px/1.35 Inter,system-ui,sans-serif}" +
      "#installBar img{width:40px;height:40px;border-radius:10px}" +
      "#installBar span{flex:1;min-width:0}" +
      "#installBar button{border:0;border-radius:10px;padding:9px 12px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}" +
      "#installBar .ib-yes{background:#1f4aa8;color:#fff}" +
      "#installBar .ib-no{background:#e6eefc;color:#0c1f4a}";
    document.head.appendChild(style);
  }

  function show(message, canInstall) {
    if (installed() || dismissedRecently() || !document.body) return;
    hide();
    injectStyle();

    var box = document.createElement("div");
    box.id = "installBar";
    box.setAttribute("role", "dialog");

    var icon = document.createElement("img");
    icon.src = "/favicon.png";
    icon.alt = "";

    var label = document.createElement("span");
    label.textContent = message;

    box.appendChild(icon);
    box.appendChild(label);
    if (canInstall) box.appendChild(button("Install", "ib-yes", install));
    box.appendChild(button(canInstall ? "Later" : "OK", "ib-no", dismiss));
    document.body.appendChild(box);
  }

  function install() {
    if (!deferred) return;
    var event = deferred;
    deferred = null;
    hide();
    event.prompt();
    event.userChoice.then(function (choice) {
      if (choice.outcome !== "accepted") dismiss();
    });
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        show("Install Durbar on your device", true);
      });
    } else {
      show("Install Durbar on your device", true);
    }
  });

  window.addEventListener("appinstalled", function () {
    deferred = null;
    hide();
  });

  window.addEventListener("load", function () {
    if (isIos()) show("To install Durbar, tap Share, then Add to Home Screen", false);
  });
})();