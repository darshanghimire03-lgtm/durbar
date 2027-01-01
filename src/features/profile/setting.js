(function () {
  var VERSION = "1.0.0";
  var INSTALL_KEY = "durbar_installed";
  var db = firebase.firestore();
  db.enablePersistence({ synchronizeTabs: true }).catch(function () {});

  var root = document.getElementById("settings");
  var modal = document.getElementById("modal");
  var user = null;
  var ready = false;
  var canInvite = false;
  var installPrompt = null;
  var inviting = false;

  localStorage.removeItem("durbar_theme");
  document.documentElement.dataset.theme = "system";

  function svg(body) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + body + "</svg>";
  }

  function line(d) { return '<path d="' + d + '"/>'; }

  function solid(d) { return '<path class="solid" d="' + d + '"/>'; }

  function dot(x, y, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>'; }

  var ICONS = {
    login: svg(line("M14 4h5v16h-5M4 12h10M10 8l4 4-4 4")),
    account: svg(solid("M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z")),
    website: svg(dot(12, 12, 9) + line("M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.500-3.8 9c-2.5-2.5-3.8-5.5-3.8-9s1.3-6.500 3.8-9z")),
    invite: svg(solid("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z")),
    share: svg(dot(18, 5, 2.5) + dot(6, 12, 2.5) + dot(18, 19, 2.5) + line("M8.2 10.8l7.6-4.5M8.2 13.2l7.6 4.5")),
    install: svg(line("M4 4h16v4H4zM5 8v12h14V8M10 12h4")),
    storage: svg(line("M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3M2 2l20 20")),
    notifications: svg(solid("M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4a1.5 1.5 0 0 0-3 0v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z")),
    apk: svg(line("M12 4v11M7 10l5 5 5-5M5 20h14")),
    version: svg(solid("M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z")),
    logout: svg(line("M10 4H5v16h5M10 12h10M16 8l4 4-4 4"))
  };

  var CHEVRON = svg(line("M9 6l6 6-6 6"));

  function get(key, fallback) {
    var v = localStorage.getItem(key);
    return v === null ? fallback : v;
  }

  function isOn(key) { return get(key, "true") === "true"; }

  function toast(message) {
    var el = document.getElementById("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { el.classList.remove("show"); }, 3000);
  }

  function standalone() {
    return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  }

  function installed() {
    return standalone() || get(INSTALL_KEY, "false") === "true";
  }

  function row(action, title, end, cls) {
    return '<button type="button" class="row ' + (cls || "") + '" data-action="' + action + '"><span class="icon">' + ICONS[action] +
      '</span><span class="grow">' + title + '</span><span class="end">' + (end || CHEVRON) + "</span></button>";
  }

  function card(rows, cls) { return '<div class="card ' + (cls || "") + '">' + rows + "</div>"; }

  function label(text) { return '<h2 class="label">' + text + "</h2>"; }

  function render() {
    if (!ready) return;
    var pill = installed() ? '<span class="pill done">Installed</span>' : '<span class="pill">Install</span>';
    root.innerHTML =
      (user ? "" : card(row("login", "Guest", "Login ›"))) +
      label("Account Settings") +
      card((user ? row("account", "Account Center") : "") + row("website", "Website")) +
      label("Invite and Share") +
      card((canInvite ? row("invite", "Invite Professor") : "") + row("share", "Share app")) +
      label("Permissions") +
      card(row("install", "Install web app", pill) + row("storage", "Storage") + row("notifications", "Notifications")) +
      label("App info") +
      card(row("apk", "Download Android app") + row("version", "App version", VERSION)) +
      (user ? card(row("logout", "Log Out", "", "red"), "gap") : "");
  }

  function open(html, sheet) {
    modal.className = sheet ? "sheet" : "";
    modal.innerHTML = html;
    if (!modal.open) modal.showModal();
  }

  function switchItem(key, title, info, disabled) {
    return '<label class="item"><span class="grow">' + title + "<small>" + info + "</small></span>" +
      '<input class="switch" type="checkbox" data-key="' + key + '"' + (isOn(key) ? " checked" : "") +
      (disabled ? " disabled" : "") + "></label>";
  }

  function notificationSheet() {
    var off = !isOn("toggle_notification");
    var blocked = window.Notification && Notification.permission !== "granted";
    open("<h2>Notifications</h2><p>Choose what you want to hear about</p>" +
      (blocked ? '<button class="item red" data-action="allow">Notifications are not allowed. Tap to allow.</button>' : "") +
      switchItem("toggle_notification", "All notifications", "Turn everything on or off") +
      switchItem("toggle_notification_posts", "Posts", "New posts from your class", off) +
      switchItem("toggle_notification_calendar", "Calendar", "Tests, exams, events and vacations", off) +
      switchItem("toggle_notification_notes", "Notes", "New notes in your subjects", off) +
      switchItem("toggle_notification_updates", "App update", "New versions of the app", off) +
      '<a class="item" href="/src/features/notifications/notifications.html">Recent alerts</a>', true);
  }

  function storageSheet() {
    open("<h2>Storage</h2><p>Offline sync and saved files</p>" +
      switchItem("sync_wifi_only", "Sync over WiFi only", "Don't use mobile data to sync") +
      switchItem("sync_posts", "Posts sync", "Latest posts for offline use") +
      switchItem("sync_notes", "Notes sync", "Notes for offline use") +
      switchItem("sync_mock", "Mock sync", "Mock questions for offline use") +
      switchItem("sync_calendar", "Calendar sync", "Events for offline use") +
      '<button class="item red" data-action="clearCache"><span class="grow">Clear cache</span><span id="size">…</span></button>' +
      '<button class="item red" data-action="askClear"><span class="grow">Clear data</span>Signs you out</button>', true);
    showSize();
  }

  function showSize() {
    if (!navigator.storage || !navigator.storage.estimate) return;
    navigator.storage.estimate().then(function (e) {
      var el = document.getElementById("size");
      if (el) el.textContent = (e.usage / 1048576).toFixed(1) + " MB";
    });
  }

  function confirmBox(title, text, action, button) {
    open("<h2>" + title + "</h2><p>" + text + '</p><div class="actions"><button data-action="close">Cancel</button>' +
      '<button class="danger" data-action="' + action + '">' + button + "</button></div>");
  }

  function sync(force) {
    var net = navigator.connection;
    if (!user || !navigator.onLine) return;
    if (isOn("sync_wifi_only") && net && net.type === "cellular") return;
    if (!force && Date.now() - Number(get("sync_last", 0)) < 21600000) return;
    var server = { source: "server" };
    var jobs = [];
    if (isOn("sync_posts")) jobs.push(db.collection("posts").orderBy("createdAt", "desc").limit(100).get(server));
    if (isOn("sync_notes")) jobs.push(db.collectionGroup("unitItems").get(server));
    if (isOn("sync_mock")) jobs.push(db.collection("mocks").get(server));
    if (isOn("sync_calendar")) jobs.push(db.collection("calendar").get(server));
    Promise.all(jobs).then(function () { localStorage.setItem("sync_last", Date.now()); }).catch(function () {});
  }

  function share(data) {
    if (navigator.share) return navigator.share(data).catch(function () {});
    navigator.clipboard.writeText(data.url)
      .then(function () { toast("Link copied"); })
      .catch(function () { prompt("Copy this link", data.url); });
  }

  function makeToken() {
    var n = crypto.getRandomValues(new Uint32Array(8));
    return Array.from(n, function (v, i) {
      return i < 6 ? v % 10 : String.fromCharCode(65 + v % 26);
    }).join("");
  }

  function createInvite(attempt) {
    if (!rtdb || attempt >= 5) {
      inviting = false;
      toast("Unable to create invite link. Try again");
      return;
    }
    var token = makeToken();
    rtdb.ref("invite/proflinks/" + token).transaction(function (current) {
      if (current !== null) return;
      return { accessToken: token, createdAt: Date.now(), creatorUid: user.uid };
    }).then(function (result) {
      if (!result.committed) return createInvite(attempt + 1);
      inviting = false;
      var url = location.origin + "/signup/prof/" + token + "/";
      open('<h2>Invite Professor</h2><p style="word-break:break-all">' + url + '</p><div class="actions">' +
        '<button data-action="close">Cancel</button><button data-action="sendInvite" data-url="' + url + '">Share</button></div>');
    }).catch(function (e) {
      inviting = false;
      toast("Unable to create invite link: " + e.message);
    });
  }

  function clearCaches() {
    if (!window.caches) return Promise.resolve();
    return caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return caches.delete(k); }));
    });
  }

  var actions = {
    login: function () { location.href = "/?next=" + encodeURIComponent(location.pathname); },
    account: function () { location.href = "/src/features/profile/account.html"; },
    website: function () { location.href = "/"; },
    share: function () { share({ title: "Durbar", text: "Join me on Durbar", url: location.origin + "/" }); },
    invite: function () {
      if (inviting) return;
      inviting = true;
      createInvite(0);
    },
    sendInvite: function (el) {
      share({ title: "Invite professor", url: el.dataset.url });
      modal.close();
    },
    install: function () {
      if (installed()) return toast("Already installed");
      if (!installPrompt) return toast("Open the browser menu, then tap Install app or Add to Home Screen");
      installPrompt.prompt();
      installPrompt = null;
    },
    storage: storageSheet,
    notifications: notificationSheet,
    allow: function () { Notification.requestPermission().then(notificationSheet); },
    apk: function () {
      rtdbGet("config/app_update/downloadUrl").then(function (snap) {
        var url = String(snap.val() || "").trim();
        if (!/^https?:\/\//i.test(url)) return toast("The download link isn't available right now");
        location.href = url;
      }).catch(function () { toast("Couldn't get the download link"); });
    },
    clearCache: function () {
      clearCaches().then(function () {
        showSize();
        modal.close();
        toast("Cache cleared");
      });
    },
    askClear: function () {
      confirmBox("Clear all data?", "This signs you out and erases saved settings and offline data.", "clearData", "Clear data");
    },
    clearData: function () {
      clearCaches()
        .then(logoutOnly)
        .then(function () { return db.terminate(); })
        .then(function () { return db.clearPersistence(); })
        .catch(function () {})
        .then(function () {
          localStorage.clear();
          location.replace("/");
        });
    },
    logout: function () { confirmBox("Log Out", "Are you sure you want to log out?", "doLogout", "Log Out"); },
    doLogout: function () { logout(); },
    close: function () { modal.close(); }
  };

  function logoutOnly() {
    var clear = typeof clearDomainSession === "function" ? clearDomainSession() : Promise.resolve();
    return clear.then(function () { return auth.signOut(); });
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-action]");
    if (el && actions[el.dataset.action]) actions[el.dataset.action](el);
    else if (e.target === modal) modal.close();
  });

  modal.addEventListener("change", function (e) {
    var key = e.target.dataset.key;
    if (!key) return;
    localStorage.setItem(key, e.target.checked);
    if (key === "toggle_notification") notificationSheet();
    if (key.indexOf("sync_") === 0) sync(true);
  });

  var back = document.getElementById("backBtn");
  back.innerHTML = svg(line("M20 12H5M11 6l-6 6 6 6"));
  back.addEventListener("click", function () {
    if (history.length > 1) history.back();
    else location.href = "/";
  });

  if (standalone()) localStorage.setItem(INSTALL_KEY, "true");

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    installPrompt = e;
    localStorage.removeItem(INSTALL_KEY);
    render();
  });

  window.addEventListener("appinstalled", function () {
    installPrompt = null;
    localStorage.setItem(INSTALL_KEY, "true");
    render();
  });

  auth.onAuthStateChanged(function (u) {
    user = u;
    ready = true;
    canInvite = false;
    render();
    if (!u) return;
    sync(false);
    docGet("users/" + u.uid).then(function (snap) {
      var role = String((snap.val() || {}).role || "").toLowerCase();
      canInvite = role === "captain" || role === "professor";
      render();
    }).catch(function () {});
  });
})();