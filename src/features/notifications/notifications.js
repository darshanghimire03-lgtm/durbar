(function () {
  var CACHE_NAME = "durbar-push";
  var CATEGORY_KEY = "/__notify_categories";
  var LIST_KEY = "/__notify_list";
  var NAMES = { posts: "Posts", notes: "Notes", events: "Events" };

  var statusEl = document.getElementById("ntStatus");
  var actionBtn = document.getElementById("ntAction");
  var listEl = document.getElementById("ntList");
  var clearBtn = document.getElementById("ntClear");
  var switches = document.querySelectorAll("[data-category]");

  function readJson(key, fallback) {
    if (!("caches" in window)) return Promise.resolve(fallback);
    return caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(key);
    }).then(function (res) {
      return res ? res.json() : fallback;
    }).catch(function () {
      return fallback;
    });
  }

  function writeJson(key, value) {
    if (!("caches" in window)) return Promise.resolve();
    return caches.open(CACHE_NAME).then(function (cache) {
      return cache.put(key, new Response(JSON.stringify(value)));
    }).catch(function () {});
  }

  function isIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function installed() {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }

  function setStatus(message, label, handler) {
    statusEl.textContent = message;
    actionBtn.hidden = !label;
    actionBtn.textContent = label || "";
    actionBtn.onclick = handler || null;
  }

  function sendTest() {
    navigator.serviceWorker.ready.then(function (reg) {
      return reg.showNotification("Durbar", {
        body: "Notifications are working on this device.",
        icon: "/favicon.png",
        badge: "/favicon.png",
        tag: "durbar-test",
        data: { url: "/src/features/notifications/notifications.html" }
      });
    }).catch(function () {
      statusEl.textContent = "Couldn't show a test notification.";
    });
  }

  function turnOn() {
    Notification.requestPermission().then(function (result) {
      if (result === "granted") location.reload();
      else showStatus();
    });
  }

  function showStatus() {
    if (isIos() && !installed()) {
      setStatus("On iPhone, add Durbar to your Home Screen first, then open it from there.");
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setStatus("This device or browser doesn't support notifications. iPhone needs iOS 16.4 or newer.");
      return;
    }
    if (Notification.permission === "granted") {
      setStatus("On", "Send test", sendTest);
    } else if (Notification.permission === "denied") {
      setStatus("Blocked. Allow notifications for Durbar in your device settings.");
    } else {
      setStatus("Off", "Turn on", turnOn);
    }
  }

  function timeLabel(at) {
    return new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderList() {
    readJson(LIST_KEY, []).then(function (items) {
      items = Array.isArray(items) ? items : [];
      listEl.textContent = "";
      clearBtn.hidden = !items.length;
      if (!items.length) {
        listEl.appendChild(el("div", "nt-empty", "No notifications yet"));
        return;
      }
      items.forEach(function (item) {
        var row = el("a", "row");
        row.href = typeof item.url === "string" && item.url.charAt(0) === "/" ? item.url : "/";
        var info = el("span", "row-text");
        info.appendChild(el("span", "row-label", item.title));
        info.appendChild(el("span", "nt-body", item.body));
        info.appendChild(el("span", "row-sub", (NAMES[item.category] || "Update") + " \u00b7 " + timeLabel(item.at)));
        row.appendChild(info);
        listEl.appendChild(row);
      });
    });
  }

  readJson(CATEGORY_KEY, {}).then(function (saved) {
    switches.forEach(function (input) {
      input.checked = !saved || saved[input.getAttribute("data-category")] !== false;
    });
  });

  switches.forEach(function (input) {
    input.addEventListener("change", function () {
      var value = {};
      switches.forEach(function (item) {
        value[item.getAttribute("data-category")] = item.checked;
      });
      writeJson(CATEGORY_KEY, value);
    });
  });

  clearBtn.addEventListener("click", function () {
    writeJson(LIST_KEY, []).then(renderList);
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/firebase-messaging-sw.js").catch(function () {});
    navigator.serviceWorker.addEventListener("message", function (event) {
      if (event.data && event.data.type === "notifications-updated") renderList();
    });
    navigator.serviceWorker.startMessages();
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      showStatus();
      renderList();
    }
  });

  showStatus();
  renderList();
})();