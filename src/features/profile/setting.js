(function () {
  var VERSION = "1.0.0";
  var db = firebase.firestore();
  db.enablePersistence({ synchronizeTabs: true }).catch(function () {});

  var root = document.getElementById("settings");
  var modal = document.getElementById("modal");
  var user = null;
  var canInvite = false;
  var installPrompt = null;
  var inviting = false;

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

  function installed() {
    return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  }

  function row(action, icon, title, end, cls) {
    return '<button type="button" class="row ' + (cls || "") + '" data-action="' + action + '"><span class="icon">' + icon +
      '</span><span class="grow">' + title + '</span><span class="end">' + (end || "›") + "</span></button>";
  }

  function card(rows, cls) { return '<div class="card ' + (cls || "") + '">' + rows + "</div>"; }

  function label(text) { return '<h2 class="label">' + text + "</h2>"; }

  function render() {
    var toggle = '<input class="switch" type="checkbox" tabindex="-1" aria-label="Install app"' + (installed() ? " checked" : "") + ">";
    root.innerHTML =
      (user ? "" : card(row("login", "👤", "Guest", "Login ›"))) +
      label("Account Settings") +
      card((user ? row("account", "🛡️", "Account Center") : "") + row("website", "🌐", "Website")) +
      label("Invite and Share") +
      card((canInvite ? row("invite", "🎓", "Invite Professor") : "") + row("share", "🔗", "Share app")) +
      label("Permissions") +
      card(row("install", "📲", "Install app", toggle) + row("storage", "💾", "Storage") + row("notifications", "🔔", "Notifications")) +
      label("App info") +
      card(row("theme", "🎨", "Appearance") + row("update", "🔄", "Check for update") +
        row("apk", "⬇️", "Download Android app") + row("", "ℹ️", "App version", VERSION)) +
      (user ? card(row("logout", "🚪", "Log Out", "", "red"), "gap") : "");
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
    theme: function () {
      var current = get("durbar_theme", "system");
      open("<h2>Appearance</h2><p></p>" + [["system", "System default"], ["light", "Light"], ["dark", "Dark"]].map(function (t) {
        return '<button class="item" data-action="setTheme" data-theme-value="' + t[0] + '">' +
          (t[0] === current ? "◉ " : "○ ") + t[1] + "</button>";
      }).join("") + '<div class="actions"><button data-action="close">Cancel</button></div>');
    },
    setTheme: function (el) {
      localStorage.setItem("durbar_theme", el.dataset.themeValue);
      document.documentElement.dataset.theme = el.dataset.themeValue;
      modal.close();
    },
    update: function () {
      if (!navigator.serviceWorker) return location.reload();
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (!reg) return location.reload();
        return reg.update().then(function () {
          if (reg.installing || reg.waiting) location.reload();
          else toast("You're up to date");
        });
      }).catch(function () { toast("Couldn't check for update"); });
    },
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

  document.getElementById("backBtn").addEventListener("click", function () {
    if (history.length > 1) history.back();
    else location.href = "/";
  });

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    installPrompt = e;
  });
  window.addEventListener("appinstalled", render);

  auth.onAuthStateChanged(function (u) {
    user = u;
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