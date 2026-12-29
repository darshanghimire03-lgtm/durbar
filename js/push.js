(function () {
  var SW_URL = "/firebase-messaging-sw.js";
  var ENDPOINT = "/api/push-register";
  var DISMISS_KEY = "durbar_push_dismissed";
  var SYNC_KEY = "durbar_push_sync";
  var DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
  var SYNC_MS = 24 * 60 * 60 * 1000;

  var user = null;
  var registration = null;
  var messaging = null;
  var vapidKey = "";
  var working = null;

  function supported() {
    return "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window &&
      typeof firebase !== "undefined" &&
      typeof firebase.messaging === "function" &&
      (typeof firebase.messaging.isSupported !== "function" || firebase.messaging.isSupported());
  }

  function readStore(key) {
    try {
      return window.localStorage.getItem(key) || "";
    } catch (e) {
      return "";
    }
  }

  function writeStore(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {}
  }

  function getRegistration() {
    if (registration) return Promise.resolve(registration);
    return navigator.serviceWorker.register(SW_URL).then(function (reg) {
      registration = reg;
      return navigator.serviceWorker.ready;
    }).then(function () {
      return registration;
    });
  }

  function tellWorker(uid) {
    if (!("serviceWorker" in navigator)) return;
    var ready = uid ? getRegistration() : navigator.serviceWorker.getRegistration();
    Promise.resolve(ready).then(function (reg) {
      var worker = reg && (reg.active || reg.waiting || reg.installing);
      if (worker) worker.postMessage({ type: "uid", uid: uid || "" });
    }).catch(function () {});
  }

  function loadVapid() {
    if (vapidKey) return Promise.resolve(vapidKey);
    return fetch(ENDPOINT, { cache: "no-store" }).then(function (res) {
      return res.json();
    }).then(function (data) {
      vapidKey = data && data.vapidKey ? String(data.vapidKey) : "";
      return vapidKey;
    });
  }

  function callServer(body) {
    return user.getIdToken().then(function (idToken) {
      return fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + idToken
        },
        body: JSON.stringify(body)
      });
    }).then(function (res) {
      if (!res.ok) throw new Error("push-register " + res.status);
      return res.json();
    });
  }

  function recentlySynced(stamp) {
    try {
      var saved = JSON.parse(readStore(SYNC_KEY) || "null");
      return !!saved && saved.stamp === stamp && Date.now() - saved.at < SYNC_MS;
    } catch (e) {
      return false;
    }
  }

  function enable() {
    if (working) return working;
    working = Promise.all([getRegistration(), loadVapid()]).then(function (parts) {
      if (!parts[1]) throw new Error("Missing FIREBASE_VAPID_KEY");
      if (!messaging) messaging = firebase.messaging();
      return messaging.getToken({ vapidKey: parts[1], serviceWorkerRegistration: parts[0] });
    }).then(function (token) {
      if (!token || !user) return null;
      var stamp = user.uid + "|" + token;
      if (recentlySynced(stamp)) return null;
      return callServer({ token: token, action: "add" }).then(function (data) {
        if (data && !data.skipped) {
          writeStore(SYNC_KEY, JSON.stringify({ stamp: stamp, at: Date.now() }));
        }
      });
    }).catch(function (err) {
      console.warn("Push setup failed", err);
    }).then(function () {
      working = null;
    });
    return working;
  }

  function injectStyle() {
    if (document.getElementById("pushPromptStyle")) return;
    var style = document.createElement("style");
    style.id = "pushPromptStyle";
    style.textContent =
      "#pushPrompt{position:fixed;top:calc(12px + env(safe-area-inset-top));left:12px;right:12px;max-width:420px;margin:0 auto;z-index:99999;" +
      "display:flex;align-items:center;gap:10px;padding:12px 14px;background:#fff;color:#111;border-radius:14px;" +
      "box-shadow:0 8px 28px rgba(0,0,0,.18);font:500 14px/1.35 Inter,system-ui,sans-serif}" +
      "#pushPrompt span{flex:1}" +
      "#pushPrompt button{border:0;border-radius:10px;padding:8px 12px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}" +
      "#pushPrompt .pp-yes{background:#0b3bff;color:#fff}" +
      "#pushPrompt .pp-no{background:#eef0f4;color:#333}";
    document.head.appendChild(style);
  }

  function hidePrompt() {
    var box = document.getElementById("pushPrompt");
    if (box) box.remove();
  }

  function showPrompt() {
    if (document.getElementById("pushPrompt") || !document.body) return;
    injectStyle();

    var box = document.createElement("div");
    box.id = "pushPrompt";
    box.setAttribute("role", "dialog");

    var label = document.createElement("span");
    label.textContent = "Get notified about new posts, notes and events.";

    var yes = document.createElement("button");
    yes.type = "button";
    yes.className = "pp-yes";
    yes.textContent = "Enable";
    yes.addEventListener("click", function () {
      hidePrompt();
      Notification.requestPermission().then(function (result) {
        if (result === "granted") enable();
        else writeStore(DISMISS_KEY, String(Date.now()));
      }).catch(function () {});
    });

    var no = document.createElement("button");
    no.type = "button";
    no.className = "pp-no";
    no.textContent = "Not now";
    no.addEventListener("click", function () {
      writeStore(DISMISS_KEY, String(Date.now()));
      hidePrompt();
    });

    box.appendChild(label);
    box.appendChild(yes);
    box.appendChild(no);
    document.body.appendChild(box);
  }

  function dismissedRecently() {
    var at = parseInt(readStore(DISMISS_KEY), 10);
    return !!at && Date.now() - at < DISMISS_MS;
  }

  function evaluate() {
    if (!user || !supported()) return;
    if (Notification.permission === "granted") {
      enable();
    } else if (Notification.permission === "default" && !dismissedRecently()) {
      showPrompt();
    }
  }

  auth.onAuthStateChanged(function (current) {
    user = current;
    if (!current) {
      hidePrompt();
      tellWorker("");
      return;
    }
    if (!supported()) return;
    tellWorker(current.uid);
    evaluate();
  });
})();