(function () {
  var EXPIRY_MS = 24 * 60 * 60 * 1000;
  var EDIT_MS = 30 * 60 * 1000;
  var DELETE_MS = 24 * 60 * 60 * 1000;
  var TICK_MS = 60000;
  var GROUP_WINDOW = 200;
  var MAX_PHOTOS = 5;
  var MAX_SIDE = 1600;
  var MAX_BLOB_BYTES = 2900000;
  var CACHE_DIRECT_MAX = 300;
  var CACHE_GROUP_MAX = 100;
  var CREATOR_ROLES = ["professor", "moderator", "captain"];
  var AI_URL = "/html/ai.html";
  var PROFILE_URL = "/html/profile.html";
  var SVG_NS = "http://www.w3.org/2000/svg";
  var URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;

  var ICONS = {
    back: "M15 5l-7 7 7 7",
    send: "M12 19V5M5 12l7-7 7 7",
    photo: "M5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM4 16l4.5-4.5L13 16l3-3 4 4",
    dots: "M12 5.5v.01M12 12v.01M12 18.5v.01",
    close: "M6 6l12 12M18 6L6 18",
    tick: "M5 12.5l4.5 4.5L19 7.5",
    tick2: "M1.5 12.5l4.5 4.5L15 7.5M10 16l1 1L21 7.5",
    mute: "M4 9v6h4l5 4V5L8 9zM17 9.5l4 5M21 9.5l-4 5",
    reply: "M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6v1",
    forward: "M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6v1",
    copy: "M9 9h10v11H9zM5 15V4h10",
    edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
    trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
    info: "M12 11v6M12 7.5v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
    phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z",
    user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-4 3.6-6 8-6s8 2 8 6",
    add: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M18 8v6M15 11h6",
    dot: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
    leave: "M10 5H5v14h5M15 8l4 4-4 4M19 12H9"
  };

  var listEl = document.getElementById("chatList");
  var emptyEl = document.getElementById("chatEmpty");
  var searchEl = document.getElementById("chatSearch");
  var chipsEl = document.getElementById("chatChips");
  var newGroupBtn = document.getElementById("chatNewGroup");
  var roomEl = document.getElementById("chatRoom");
  var sheetEl = document.getElementById("chatSheet");
  var lightEl = document.getElementById("chatLightbox");
  var toastEl = document.getElementById("toast");

  if (!listEl || !roomEl || !sheetEl) {
    window.Tabs = window.Tabs || {};
    window.Tabs.chats = { start: function () {}, show: function () {} };
    return;
  }

  var msgsEl = document.getElementById("roomMsgs");
  var avatarSlot = document.getElementById("roomAvatar");
  var nameEl = document.getElementById("roomName");
  var subEl = document.getElementById("roomSub");
  var barEl = document.getElementById("roomBar");
  var barTitleEl = document.getElementById("roomBarTitle");
  var barTextEl = document.getElementById("roomBarText");
  var previewEl = document.getElementById("roomPreview");
  var mentionEl = document.getElementById("roomMention");
  var inputEl = document.getElementById("roomInput");
  var sendBtn = document.getElementById("roomSend");
  var fileEl = document.getElementById("roomFile");
  var lbImg = document.getElementById("lbImg");
  var viewEl = listEl.closest(".view");

  var me = "";
  var started = false;
  var users = {};
  var groups = {};
  var myChats = [];
  var direct = {};
  var gm = {};
  var outgoing = [];
  var pendingChats = {};
  var prefs = { muted: {}, unread: {}, cleared: {}, hidden: {} };
  var delivering = {};
  var marking = {};
  var filter = "all";
  var term = "";
  var room = null;
  var pending = [];
  var replying = null;
  var editing = null;
  var nextPhotoId = 1;
  var renderFrame = 0;
  var saveTimer = 0;
  var toastTimer = 0;
  var usersLoaded = false;
  var groupsLoaded = false;
  var groupsUnsub = null;
  var avatarSig = "";
  var longPress = false;
  var light = { list: [], index: 0 };

  function noop() {}

  function isString(v) {
    return typeof v === "string" && v !== "";
  }

  function values(map) {
    var source = map || {};
    return Object.keys(source).map(function (k) { return source[k]; });
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function icon(name) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    var path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", ICONS[name] || "");
    svg.appendChild(path);
    return svg;
  }

  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  function readJson(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function clip(text, max) {
    var value = String(text || "").replace(/\s+/g, " ").trim();
    return value.length > max ? value.slice(0, max - 1) + "…" : value;
  }

  function cap(text) {
    var value = String(text || "");
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
  }

  function escapeRe(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function clock(ts) {
    return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function startOfDay(ts) {
    var d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function listTime(ts) {
    var today = startOfDay(Date.now());
    var day = 86400000;
    if (ts >= today) return clock(ts);
    if (ts >= today - day) return "Yesterday";
    if (ts >= today - 6 * day) return new Date(ts).toLocaleDateString([], { weekday: "short" });
    return new Date(ts).toLocaleDateString([], { day: "numeric", month: "short" });
  }

  function dayLabel(ts) {
    var today = startOfDay(Date.now());
    var day = 86400000;
    var d = startOfDay(ts);
    if (d === today) return "Today";
    if (d === today - day) return "Yesterday";
    return new Date(ts).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
  }

  function bySent(a, b) {
    return (a.sentAt - b.sentAt) || (a.id < b.id ? -1 : 1);
  }

  function normUser(uid, d) {
    return {
      uid: uid,
      fullName: String(d.fullName || ""),
      profileImageUrl: String(d.profileImageUrl || ""),
      role: String(d.role || "student").trim().toLowerCase(),
      phone: String(d.phone || ""),
      section: String(d.section || ""),
      bio: String(d.bio || ""),
      chats: Array.isArray(d.chats) ? d.chats.filter(isString) : []
    };
  }

  function normGroup(id, d) {
    return {
      groupId: String(d.groupId || id),
      name: String(d.name || ""),
      profileUrl: String(d.profileUrl || ""),
      uid: Array.isArray(d.uid) ? d.uid.filter(isString) : [],
      admin: Array.isArray(d.admin) ? d.admin.filter(isString) : [],
      createdBy: String(d.createdBy || ""),
      createdAt: Number(d.createdAt) || 0
    };
  }

  function nameOf(uid) {
    var u = users[uid];
    return u && u.fullName ? u.fullName : "User";
  }

  function firstName(uid) {
    return nameOf(uid).split(" ")[0];
  }

  function roleLabel(u) {
    return cap(u.role);
  }

  function parseMsg(id, v) {
    var raw = v || {};
    var img = [];
    if (Array.isArray(raw.img)) {
      img = raw.img;
    } else if (raw.img && typeof raw.img === "object") {
      img = Object.keys(raw.img).map(function (k) { return raw.img[k]; });
    } else if (typeof raw.img === "string" && raw.img) {
      img = [raw.img];
    }
    if (!img.length && typeof raw.imgUrl === "string" && raw.imgUrl) img = [raw.imgUrl];
    img = img.filter(isString);

    var seenBy = [];
    var isSeen = false;
    if (raw.isSeen && typeof raw.isSeen === "object") {
      seenBy = Object.keys(raw.isSeen);
    } else {
      isSeen = raw.isSeen === true;
    }

    return {
      id: id,
      senderId: String(raw.senderId || ""),
      text: String(raw.text || ""),
      img: img,
      isSeen: isSeen,
      seenBy: seenBy,
      isDelivered: raw.isDelivered === true,
      sentAt: Number(raw.sentAt || raw.createdAt) || 0,
      replyTo: String(raw.replyTo || ""),
      editedAt: Number(raw.editedAt) || 0,
      uploading: false
    };
  }

  function previewOf(m) {
    var body = m.text.replace(/\n/g, " ").trim();
    var n = m.img.length;
    if (n > 1) return "📷 " + n + " photos" + (body ? " • " + body : "");
    if (n === 1) return "📷 " + (body || "Photo");
    return body || "Message";
  }

  function tickOf(m) {
    if (m.isSeen) return 3;
    if (m.isDelivered) return 2;
    return 1;
  }

  function cacheKey() {
    return "durbar_chat_cache_" + me;
  }

  function prefsKey() {
    return "durbar_chat_prefs_" + me;
  }

  function trimMap(map, cutoff, max) {
    var list = values(map).filter(function (m) { return !cutoff || m.sentAt >= cutoff; }).sort(bySent).slice(-max);
    var out = {};
    list.forEach(function (m) { out[m.id] = m; });
    return out;
  }

  function loadLocal() {
    var p = readJson(prefsKey(), null);
    if (p) {
      ["muted", "unread", "cleared", "hidden"].forEach(function (k) { prefs[k] = p[k] || {}; });
    }
    var c = readJson(cacheKey(), null);
    if (!c) return;
    users = c.users || {};
    groups = c.groups || {};
    myChats = Array.isArray(c.myChats) ? c.myChats : [];
    Object.keys(c.msgs || {}).forEach(function (id) { direct[id] = { msgs: c.msgs[id] }; });
    Object.keys(c.gmsgs || {}).forEach(function (id) { gm[id] = { msgs: c.gmsgs[id] }; });
  }

  function saveLocal() {
    saveTimer = 0;
    var cutoff = Date.now() - EXPIRY_MS;
    var msgs = {};
    var gmsgs = {};
    Object.keys(direct).forEach(function (id) { msgs[id] = trimMap(direct[id].msgs, cutoff, CACHE_DIRECT_MAX); });
    Object.keys(gm).forEach(function (id) { gmsgs[id] = trimMap(gm[id].msgs, 0, CACHE_GROUP_MAX); });
    writeJson(cacheKey(), { users: users, groups: groups, myChats: myChats, msgs: msgs, gmsgs: gmsgs });
  }

  function scheduleSave() {
    if (!saveTimer) saveTimer = setTimeout(saveLocal, 1000);
  }

  function savePrefs() {
    writeJson(prefsKey(), prefs);
    postPrefs();
  }

  function roomVisible() {
    return !!room && !!viewEl && viewEl.classList.contains("active") && document.visibilityState === "visible";
  }

  function postPrefs() {
    if (!("serviceWorker" in navigator)) return;
    var muted = Object.keys(prefs.muted).filter(function (k) { return prefs.muted[k]; });
    var active = roomVisible() ? room.key : "";
    navigator.serviceWorker.getRegistration().then(function (reg) {
      var worker = reg && (reg.active || reg.waiting || reg.installing);
      if (worker) worker.postMessage({ type: "chatprefs", active: active, muted: muted });
    }).catch(noop);
  }

  function scheduleRender() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(function () {
      renderFrame = 0;
      renderList();
      if (room) {
        renderRoomHead();
        renderRoom(false);
        markSeen();
      }
    });
  }

  function changed() {
    scheduleRender();
    scheduleSave();
  }

  function sharedChatId(uid) {
    var other = users[uid];
    if (!other) return pendingChats[uid] || "";
    var mine = {};
    myChats.forEach(function (c) { mine[c] = true; });
    var common = other.chats.filter(function (c) { return mine[c]; }).sort();
    return common[0] || pendingChats[uid] || "";
  }

  function attach(id) {
    var entry = direct[id] || (direct[id] = { msgs: {} });
    if (entry.query || !rtdb) return;
    var q = rtdb.ref("chats/" + id).orderByChild("sentAt").startAt(Date.now() - EXPIRY_MS);
    entry.query = q;
    entry.onAdd = q.on("child_added", function (s) { handleSnap(id, s); }, noop);
    entry.onChange = q.on("child_changed", function (s) { handleSnap(id, s); }, noop);
    entry.onRemove = q.on("child_removed", function (s) {
      if (direct[id]) delete direct[id].msgs[s.key];
      changed();
    }, noop);
    purgeServer(id);
  }

  function detach(id) {
    var e = direct[id];
    if (!e || !e.query) return;
    e.query.off("child_added", e.onAdd);
    e.query.off("child_changed", e.onChange);
    e.query.off("child_removed", e.onRemove);
    e.query = null;
  }

  function handleSnap(id, snap) {
    var entry = direct[id];
    if (!entry) return;
    var m = parseMsg(snap.key, snap.val());
    var cutoff = Date.now() - EXPIRY_MS;
    if (m.sentAt > 0 && m.sentAt < cutoff) {
      rtdb.ref("chats/" + id + "/" + snap.key).remove().catch(noop);
      delete entry.msgs[snap.key];
      changed();
      return;
    }
    entry.msgs[m.id] = m;
    if (m.senderId && m.senderId !== me && !m.isDelivered && !m.isSeen && !delivering[m.id]) {
      delivering[m.id] = true;
      var done = function () { delete delivering[m.id]; };
      rtdb.ref("chats/" + id + "/" + m.id + "/isDelivered").set(true).then(done, done);
    }
    dropOutgoing(m.id);
    changed();
  }

  function purgeServer(id) {
    var cutoff = Date.now() - EXPIRY_MS;
    var ref = rtdb.ref("chats/" + id);
    ref.orderByChild("sentAt").endAt(cutoff).once("value").then(function (snap) {
      var updates = {};
      var count = 0;
      snap.forEach(function (child) {
        updates[child.key] = null;
        count++;
      });
      if (count) return ref.update(updates);
      return null;
    }).catch(noop);
  }

  function syncChats() {
    var keep = {};
    myChats.forEach(function (id) { keep[id] = true; });
    Object.keys(direct).forEach(function (id) {
      if (!keep[id]) {
        detach(id);
        delete direct[id];
      }
    });
    myChats.forEach(function (id) { attach(id); });
  }

  function attachGroup(id) {
    var g = gm[id] || (gm[id] = { msgs: {} });
    if (g.query || !rtdb) return;
    var q = rtdb.ref("groupChats/" + id).orderByChild("createdAt").limitToLast(GROUP_WINDOW);
    g.query = q;
    g.cb = q.on("value", function (snap) {
      var next = {};
      snap.forEach(function (c) {
        var m = parseMsg(c.key, c.val());
        next[m.id] = m;
        dropOutgoing(m.id);
      });
      g.msgs = next;
      g.loaded = true;
      changed();
    }, noop);
  }

  function detachGroup(id) {
    var g = gm[id];
    if (!g || !g.query) return;
    g.query.off("value", g.cb);
    g.query = null;
  }

  function syncGroups() {
    Object.keys(gm).forEach(function (id) {
      if (!groups[id]) {
        detachGroup(id);
        delete gm[id];
      }
    });
    Object.keys(groups).forEach(function (id) { attachGroup(id); });
  }

  function onUsers(snap) {
    var next = {};
    snap.forEach(function (d) { next[d.id] = normUser(d.id, d.data() || {}); });
    users = next;
    usersLoaded = true;
    if (users[me]) myChats = users[me].chats;
    syncChats();
    changed();
  }

  function listenGroups() {
    if (groupsUnsub) groupsUnsub();
    groupsUnsub = fs.collection("groups").where("uid", "array-contains", me).onSnapshot(function (snap) {
      var next = {};
      snap.forEach(function (d) { next[d.id] = normGroup(d.id, d.data() || {}); });
      groups = next;
      groupsLoaded = true;
      syncGroups();
      if (room && room.kind === "g" && !groups[room.id]) {
        exitRoom();
        toast("You are no longer in this group");
      }
      changed();
    }, function () {
      setTimeout(listenGroups, 3000);
    });
  }

  function dropOutgoing(id) {
    for (var i = outgoing.length - 1; i >= 0; i--) {
      if (outgoing[i].msg.id === id) {
        outgoing[i].msg.img.forEach(revoke);
        outgoing.splice(i, 1);
      }
    }
  }

  function revoke(url) {
    if (/^blob:/.test(url)) URL.revokeObjectURL(url);
  }

  function visible(map, key, cutoff) {
    var cleared = prefs.cleared[key] || 0;
    return values(map).filter(function (m) {
      if (prefs.hidden[m.id]) return false;
      if (cutoff && m.sentAt > 0 && m.sentAt < cutoff) return false;
      if (cleared && m.sentAt <= cleared) return false;
      return true;
    }).sort(bySent);
  }

  function buildEntries() {
    var out = [];
    var cutoff = Date.now() - EXPIRY_MS;
    var mine = {};
    myChats.forEach(function (id) { mine[id] = true; });
    var byChat = {};
    Object.keys(users).forEach(function (uid) {
      if (uid === me) return;
      users[uid].chats.forEach(function (c) {
        if (mine[c] && !byChat[c]) byChat[c] = users[uid];
      });
    });

    var seenUser = {};
    Object.keys(byChat).forEach(function (chatId) {
      var other = byChat[chatId];
      var key = "u:" + other.uid;
      var list = visible((direct[chatId] || {}).msgs, key, cutoff);
      var cleared = prefs.cleared[key] || 0;
      if (!list.length && !cleared) return;
      if (seenUser[other.uid]) return;
      seenUser[other.uid] = true;
      var last = list[list.length - 1];
      out.push({
        key: key,
        kind: "u",
        id: other.uid,
        name: other.fullName || "User",
        photo: other.profileImageUrl,
        sub: last ? (last.senderId === me ? "You: " : "") + previewOf(last) : "",
        ts: last ? last.sentAt : cleared,
        unread: list.filter(function (m) { return m.senderId !== me && !m.isSeen; }).length,
        tick: last && last.senderId === me ? tickOf(last) : 0,
        muted: !!prefs.muted[key],
        marked: !!prefs.unread[key]
      });
    });

    Object.keys(groups).forEach(function (id) {
      var g = groups[id];
      var key = "g:" + id;
      var list = visible((gm[id] || {}).msgs, key, 0);
      var cleared = prefs.cleared[key] || 0;
      var last = list[list.length - 1];
      var sub = last
        ? (last.senderId === me ? "You" : firstName(last.senderId)) + ": " + previewOf(last)
        : (cleared ? "" : "Group created");
      out.push({
        key: key,
        kind: "g",
        id: id,
        name: g.name || "Group",
        photo: g.profileUrl,
        sub: sub,
        ts: last ? last.sentAt : Math.max(g.createdAt, cleared),
        unread: list.filter(function (m) { return m.senderId !== me && m.seenBy.indexOf(me) === -1; }).length,
        tick: 0,
        muted: !!prefs.muted[key],
        marked: !!prefs.unread[key]
      });
    });

    return out.sort(function (a, b) { return b.ts - a.ts; });
  }

  function avatarNode(name, photo, cls) {
    var a = el("div", "chat-av" + (cls ? " " + cls : ""));
    var letter = String(name || "?").trim().charAt(0).toUpperCase() || "?";
    if (photo) {
      var img = el("img");
      img.alt = "";
      img.loading = "lazy";
      img.src = photo;
      img.onerror = function () {
        img.remove();
        a.textContent = letter;
      };
      a.appendChild(img);
    } else {
      a.textContent = letter;
    }
    return a;
  }

  function tickNode(state) {
    var t = el("span", "tick" + (state === 3 ? " seen" : ""));
    t.appendChild(icon(state === 1 ? "tick" : "tick2"));
    return t;
  }

  function updateBadge(total) {
    var item = document.querySelector('.nav-item[data-view="chats"]');
    if (!item) return;
    var badge = item.querySelector(".nav-badge");
    if (total <= 0) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = el("span", "nav-badge");
      item.appendChild(badge);
    }
    badge.textContent = total > 99 ? "99+" : String(total);
  }

  function canCreateGroup() {
    var u = users[me];
    return !!u && CREATOR_ROLES.indexOf(u.role) !== -1;
  }

  function aiRow() {
    var li = document.createElement("li");
    var a = el("a", "chat-item");
    a.href = AI_URL;
    var av = el("div", "chat-av ai");
    var img = el("img");
    img.alt = "";
    img.src = "/assets/durbar_ai.png";
    img.onerror = function () {
      img.remove();
      av.textContent = "AI";
    };
    av.appendChild(img);
    a.appendChild(av);
    var body = el("span", "chat-body");
    var top = el("span", "chat-top");
    top.appendChild(el("span", "chat-name", "Durbar AI"));
    body.appendChild(top);
    var bottom = el("span", "chat-bottom");
    bottom.appendChild(el("span", "chat-sub", "Ask me anything"));
    body.appendChild(bottom);
    a.appendChild(body);
    li.appendChild(a);
    return li;
  }

  function itemRow(e) {
    var li = document.createElement("li");
    var unreadCount = e.unread > 0 ? e.unread : (e.marked ? 1 : 0);
    var b = el("button", "chat-item" + (unreadCount ? " unread" : ""));
    b.type = "button";
    b.appendChild(avatarNode(e.name, e.photo, e.kind === "g" ? "grp" : ""));
    var body = el("span", "chat-body");
    var top = el("span", "chat-top");
    top.appendChild(el("span", "chat-name", e.name));
    if (e.muted) {
      var m = el("span", "chat-muted");
      m.appendChild(icon("mute"));
      top.appendChild(m);
    }
    top.appendChild(el("span", "chat-time", e.ts ? listTime(e.ts) : ""));
    body.appendChild(top);
    var bottom = el("span", "chat-bottom");
    if (e.tick) bottom.appendChild(tickNode(e.tick));
    bottom.appendChild(el("span", "chat-sub", e.sub));
    if (unreadCount) bottom.appendChild(el("span", "chat-badge" + (e.muted ? " muted" : ""), unreadCount > 99 ? "99+" : String(unreadCount)));
    body.appendChild(bottom);
    b.appendChild(body);

    var timer = 0;
    b.addEventListener("touchstart", function () {
      longPress = false;
      timer = setTimeout(function () {
        longPress = true;
        showItemActions(e);
      }, 550);
    }, { passive: true });
    ["touchend", "touchmove", "touchcancel"].forEach(function (type) {
      b.addEventListener(type, function () { clearTimeout(timer); }, { passive: true });
    });
    b.addEventListener("contextmenu", function (ev) {
      ev.preventDefault();
      showItemActions(e);
    });
    b.addEventListener("click", function () {
      if (longPress) {
        longPress = false;
        return;
      }
      openRoom(e.kind, e.id, "push");
    });
    li.appendChild(b);
    return li;
  }

  function personRow(u) {
    var li = document.createElement("li");
    var b = el("button", "chat-item");
    b.type = "button";
    b.appendChild(avatarNode(u.fullName, u.profileImageUrl, ""));
    var body = el("span", "chat-body");
    var top = el("span", "chat-top");
    top.appendChild(el("span", "chat-name", u.fullName || "User"));
    body.appendChild(top);
    var bottom = el("span", "chat-bottom");
    bottom.appendChild(el("span", "chat-sub", roleLabel(u)));
    body.appendChild(bottom);
    b.appendChild(body);
    b.addEventListener("click", function () { openRoom("u", u.uid, "push"); });
    li.appendChild(b);
    return li;
  }

  function renderList() {
    var all = buildEntries();
    var total = 0;
    all.forEach(function (e) { total += e.unread > 0 ? e.unread : (e.marked ? 1 : 0); });
    updateBadge(total);
    newGroupBtn.hidden = !canCreateGroup();

    var q = term.trim().toLowerCase();
    var items = all.filter(function (e) {
      if (filter === "unread" && !(e.unread > 0 || e.marked)) return false;
      if (filter === "groups" && e.kind !== "g") return false;
      if (q && e.name.toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    var people = [];
    if (q && filter === "all") {
      people = values(users).filter(function (u) {
        return u.uid !== me && u.fullName.toLowerCase().indexOf(q) !== -1;
      }).sort(function (a, b) { return a.fullName.localeCompare(b.fullName); }).slice(0, 30);
    }

    clear(listEl);
    if (!q && filter === "all") listEl.appendChild(aiRow());
    items.forEach(function (e) { listEl.appendChild(itemRow(e)); });
    if (people.length) {
      listEl.appendChild(el("li", "chat-section", "People"));
      people.forEach(function (u) { listEl.appendChild(personRow(u)); });
    }

    var none = items.length === 0 && people.length === 0;
    emptyEl.hidden = !none;
    if (none) {
      emptyEl.textContent = q ? "No results"
        : filter === "groups" ? "No groups yet"
        : filter === "unread" ? "No unread messages"
        : "No chats yet. Search for someone to start one.";
    }
  }

  function openSheet() {
    clear(sheetEl);
    var panel = el("div", "sheet-panel");
    panel.appendChild(el("div", "sheet-grip"));
    sheetEl.appendChild(panel);
    sheetEl.hidden = false;
    return panel;
  }

  function closeSheet() {
    sheetEl.hidden = true;
    clear(sheetEl);
  }

  function addAction(panel, iconName, label, fn, danger) {
    var b = el("button", "sheet-act" + (danger ? " danger" : ""));
    b.type = "button";
    b.appendChild(icon(iconName));
    b.appendChild(el("span", "", label));
    b.addEventListener("click", function () {
      closeSheet();
      fn();
    });
    panel.appendChild(b);
    return b;
  }

  function confirmSheet(title, message, label, fn) {
    var panel = openSheet();
    panel.appendChild(el("div", "sheet-title", title));
    panel.appendChild(el("div", "sheet-sub", message));
    var row = el("div", "sheet-row");
    var cancel = el("button", "sheet-secondary", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", closeSheet);
    var ok = el("button", "sheet-primary danger", label);
    ok.type = "button";
    ok.addEventListener("click", function () {
      closeSheet();
      fn();
    });
    row.appendChild(cancel);
    row.appendChild(ok);
    panel.appendChild(row);
  }

  function toggleMute(key) {
    if (prefs.muted[key]) delete prefs.muted[key];
    else prefs.muted[key] = true;
    savePrefs();
    scheduleRender();
  }

  function clearChat(key) {
    confirmSheet("Clear chat?", "Messages will be removed from this device only.", "Clear", function () {
      prefs.cleared[key] = Date.now();
      delete prefs.unread[key];
      savePrefs();
      scheduleRender();
    });
  }

  function showItemActions(e) {
    var panel = openSheet();
    panel.appendChild(el("div", "sheet-title", e.name));
    addAction(panel, "mute", prefs.muted[e.key] ? "Unmute notifications" : "Mute notifications", function () { toggleMute(e.key); });
    addAction(panel, "dot", prefs.unread[e.key] ? "Mark as read" : "Mark as unread", function () {
      if (prefs.unread[e.key]) delete prefs.unread[e.key];
      else prefs.unread[e.key] = true;
      savePrefs();
      scheduleRender();
    });
    addAction(panel, "trash", "Clear chat", function () { clearChat(e.key); }, true);
  }

  function userItem(uid) {
    var u = users[uid];
    return { id: uid, name: u && u.fullName ? u.fullName : "User", photo: u ? u.profileImageUrl : "", sub: u ? roleLabel(u) : "" };
  }

  function byName(a, b) {
    return a.name.localeCompare(b.name);
  }

  function pickerSheet(opts) {
    var selected = {};
    var count = 0;
    var panel = openSheet();
    panel.appendChild(el("div", "sheet-title", opts.title));
    var nameInput = null;
    if (opts.withName) {
      nameInput = el("input", "sheet-input");
      nameInput.type = "text";
      nameInput.placeholder = "Group name";
      nameInput.maxLength = 40;
      panel.appendChild(nameInput);
    }
    var search = el("input", "sheet-input");
    search.type = "search";
    search.placeholder = "Search";
    panel.appendChild(search);
    var list = el("div", "pick-list");
    panel.appendChild(list);
    var go = el("button", "sheet-primary", opts.confirm);
    go.type = "button";
    go.disabled = true;
    panel.appendChild(go);

    function draw() {
      clear(list);
      var q = search.value.trim().toLowerCase();
      opts.items.filter(function (it) {
        return !q || it.name.toLowerCase().indexOf(q) !== -1;
      }).forEach(function (it) {
        var row = el("button", "pick-item" + (selected[it.id] ? " on" : ""));
        row.type = "button";
        row.appendChild(avatarNode(it.name, it.photo, it.grp ? "grp sm" : "sm"));
        var text = el("span", "pick-text");
        text.appendChild(el("span", "pick-name", it.name));
        if (it.sub) text.appendChild(el("span", "pick-sub", it.sub));
        row.appendChild(text);
        var box = el("span", "pick-box");
        box.appendChild(icon("tick"));
        row.appendChild(box);
        row.addEventListener("click", function () {
          if (selected[it.id]) {
            delete selected[it.id];
            count--;
          } else {
            selected[it.id] = true;
            count++;
          }
          row.classList.toggle("on", !!selected[it.id]);
          go.disabled = count === 0;
        });
        list.appendChild(row);
      });
      if (!list.children.length) list.appendChild(el("div", "sheet-sub", "No one found"));
    }

    search.addEventListener("input", draw);
    go.addEventListener("click", function () {
      var name = nameInput ? nameInput.value.trim() : "";
      if (opts.withName && !name) {
        toast("Enter a group name");
        nameInput.focus();
        return;
      }
      closeSheet();
      opts.onDone(Object.keys(selected), name);
    });
    draw();
  }

  function createGroup() {
    if (!canCreateGroup()) return;
    var items = Object.keys(users).filter(function (u) { return u !== me; }).map(userItem).sort(byName);
    pickerSheet({
      title: "New group",
      items: items,
      confirm: "Create group",
      withName: true,
      onDone: function (ids, name) {
        var gid = fs.collection("groups").doc().id;
        var members = [me].concat(ids.filter(function (id) { return id !== me; }));
        fs.doc("groups/" + gid).set({
          groupId: gid,
          name: name,
          profileUrl: "",
          uid: members,
          admin: [me],
          createdBy: me,
          createdAt: Date.now()
        }).then(function () {
          openRoom("g", gid, "push");
        }).catch(function () {
          toast("Could not create group");
        });
      }
    });
  }

  function showUserInfo(uid) {
    var u = users[uid];
    if (!u) return;
    var panel = openSheet();
    var head = el("div", "info-head");
    head.appendChild(avatarNode(u.fullName, u.profileImageUrl, "lg"));
    head.appendChild(el("div", "info-name", u.fullName || "User"));
    head.appendChild(el("div", "info-sub", roleLabel(u)));
    panel.appendChild(head);
    if (u.bio) panel.appendChild(el("div", "sheet-sub", u.bio));
    var phone = u.phone.replace(/[^\d+]/g, "");
    if (phone) {
      var call = el("a", "sheet-act");
      call.href = "tel:" + phone;
      call.appendChild(icon("phone"));
      call.appendChild(el("span", "", "Call " + u.phone));
      panel.appendChild(call);
    }
    var prof = el("a", "sheet-act");
    prof.href = PROFILE_URL + "?uid=" + encodeURIComponent(uid);
    prof.appendChild(icon("user"));
    prof.appendChild(el("span", "", "View profile"));
    panel.appendChild(prof);
  }

  function showGroupInfo(gid) {
    var g = groups[gid];
    if (!g) return;
    var admin = g.admin.indexOf(me) !== -1;
    var panel = openSheet();
    var head = el("div", "info-head");
    head.appendChild(avatarNode(g.name, g.profileUrl, "grp lg"));
    head.appendChild(el("div", "info-name", g.name || "Group"));
    head.appendChild(el("div", "info-sub", g.uid.length + (g.uid.length === 1 ? " member" : " members")));
    panel.appendChild(head);

    if (admin) {
      var row = el("div", "sheet-row");
      var input = el("input", "sheet-input");
      input.type = "text";
      input.value = g.name;
      input.maxLength = 40;
      input.placeholder = "Group name";
      var save = el("button", "sheet-primary slim", "Save");
      save.type = "button";
      save.addEventListener("click", function () {
        var value = input.value.trim();
        if (!value) {
          toast("Enter a group name");
          return;
        }
        fs.doc("groups/" + gid).update({ name: value }).then(function () {
          toast("Group renamed");
        }).catch(function () {
          toast("Could not rename group");
        });
      });
      row.appendChild(input);
      row.appendChild(save);
      panel.appendChild(row);
    }

    panel.appendChild(el("div", "sheet-label", "Members"));
    var list = el("div", "member-list");
    g.uid.slice().sort(function (a, b) { return nameOf(a).localeCompare(nameOf(b)); }).forEach(function (uid) {
      var u = users[uid];
      var m = el("div", "member-row");
      m.appendChild(avatarNode(nameOf(uid), u ? u.profileImageUrl : "", "sm"));
      var text = el("span", "pick-text");
      text.appendChild(el("span", "pick-name", nameOf(uid) + (uid === me ? " (You)" : "")));
      if (u) text.appendChild(el("span", "pick-sub", roleLabel(u)));
      m.appendChild(text);
      var isAdmin = g.admin.indexOf(uid) !== -1;
      if (isAdmin) m.appendChild(el("span", "member-tag", "Admin"));
      if (admin && uid !== me && !isAdmin) {
        var remove = el("button", "member-remove", "Remove");
        remove.type = "button";
        remove.addEventListener("click", function () {
          confirmSheet("Remove member?", nameOf(uid) + " will be removed from this group.", "Remove", function () {
            fs.doc("groups/" + gid).update({ uid: FieldValue.arrayRemove(uid) }).catch(function () {
              toast("Could not remove member");
            });
          });
        });
        m.appendChild(remove);
      }
      list.appendChild(m);
    });
    panel.appendChild(list);

    if (admin) {
      addAction(panel, "add", "Add members", function () {
        var items = Object.keys(users).filter(function (u) { return g.uid.indexOf(u) === -1; }).map(userItem).sort(byName);
        pickerSheet({
          title: "Add members",
          items: items,
          confirm: "Add",
          onDone: function (ids) {
            fs.doc("groups/" + gid).update({ uid: FieldValue.arrayUnion.apply(FieldValue, ids) }).catch(function () {
              toast("Could not add members");
            });
          }
        });
      });
    }

    addAction(panel, "leave", "Leave group", function () {
      confirmSheet("Leave group?", "You will stop receiving messages from this group.", "Leave", function () {
        fs.doc("groups/" + gid).update({
          uid: FieldValue.arrayRemove(me),
          admin: FieldValue.arrayRemove(me)
        }).catch(function () {
          toast("Could not leave group");
        });
      });
    }, true);
  }

  function showInfo() {
    if (!room) return;
    if (room.kind === "g") showGroupInfo(room.id);
    else showUserInfo(room.id);
  }

  function roomMenu() {
    if (!room) return;
    var key = room.key;
    var panel = openSheet();
    addAction(panel, "info", room.kind === "g" ? "Group info" : "Contact info", showInfo);
    addAction(panel, "mute", prefs.muted[key] ? "Unmute notifications" : "Mute notifications", function () { toggleMute(key); });
    addAction(panel, "trash", "Clear chat", function () { clearChat(key); }, true);
  }

  function msgRef(id) {
    if (!room) return null;
    if (room.kind === "g") return rtdb.ref("groupChats/" + room.id + "/" + id);
    var chatId = sharedChatId(room.id);
    return chatId ? rtdb.ref("chats/" + chatId + "/" + id) : null;
  }

  function roomMessages() {
    if (!room) return [];
    var cutoff = Date.now() - EXPIRY_MS;
    var list;
    if (room.kind === "u") {
      var entry = direct[sharedChatId(room.id)];
      list = visible(entry ? entry.msgs : {}, room.key, cutoff);
    } else {
      var g = gm[room.id];
      list = visible(g ? g.msgs : {}, room.key, 0);
    }
    outgoing.forEach(function (o) {
      if (o.key !== room.key) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === o.msg.id) return;
      }
      list.push(o.msg);
    });
    return list.sort(bySent);
  }

  function renderRoomHead() {
    var name;
    var sub = "";
    var photo = "";
    var grp = false;
    if (room.kind === "g") {
      var g = groups[room.id];
      name = g ? g.name || "Group" : "Group";
      sub = g ? g.uid.length + (g.uid.length === 1 ? " member" : " members") : "";
      photo = g ? g.profileUrl : "";
      grp = true;
    } else {
      var u = users[room.id];
      name = u ? u.fullName || "User" : "Chat";
      sub = u ? roleLabel(u) : "";
      photo = u ? u.profileImageUrl : "";
    }
    nameEl.textContent = name;
    subEl.textContent = sub;
    var sig = room.key + "|" + name + "|" + photo;
    if (sig !== avatarSig) {
      avatarSig = sig;
      clear(avatarSlot);
      avatarSlot.appendChild(avatarNode(name, photo, grp ? "grp" : ""));
    }
  }

  function mentionRegex() {
    if (!room || room.kind !== "g" || !groups[room.id]) return null;
    var names = groups[room.id].uid.map(function (uid) { return users[uid] ? users[uid].fullName : ""; })
      .filter(Boolean)
      .sort(function (a, b) { return b.length - a.length; })
      .map(escapeRe);
    return names.length ? new RegExp("(@(?:" + names.join("|") + "))", "g") : null;
  }

  function richText(text, mre) {
    var frag = document.createDocumentFragment();
    text.split(URL_RE).forEach(function (part, i) {
      if (i % 2 === 1) {
        var a = el("a", "msg-link", part);
        a.href = part;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        frag.appendChild(a);
        return;
      }
      if (!mre) {
        frag.appendChild(document.createTextNode(part));
        return;
      }
      part.split(mre).forEach(function (seg, j) {
        if (j % 2 === 1) frag.appendChild(el("span", "msg-mention", seg));
        else frag.appendChild(document.createTextNode(seg));
      });
    });
    return frag;
  }

  function photosNode(m) {
    var shown = m.img.slice(0, 4);
    var grid = el("div", "msg-photos n" + shown.length + (m.uploading ? " busy" : ""));
    shown.forEach(function (url, i) {
      var ph = el("div", "ph");
      var img = el("img");
      img.alt = "";
      img.loading = "lazy";
      img.src = url;
      ph.appendChild(img);
      if (i === 3 && m.img.length > 4) ph.appendChild(el("div", "ph-more", "+" + (m.img.length - 4)));
      ph.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (!m.uploading) openPhotos(m.img, i);
      });
      grid.appendChild(ph);
    });
    return grid;
  }

  function bubble(m, byId, mre) {
    var mine = m.senderId === me;
    var row = el("div", "msg-row " + (mine ? "mine" : "theirs"));
    row.setAttribute("data-id", m.id);
    if (room.kind === "g" && !mine) {
      var u = users[m.senderId];
      row.appendChild(avatarNode(nameOf(m.senderId), u ? u.profileImageUrl : "", "sm"));
    }
    var b = el("div", "msg-bubble");
    if (room.kind === "g" && !mine) b.appendChild(el("div", "msg-name", nameOf(m.senderId)));

    var original = m.replyTo ? byId[m.replyTo] : null;
    if (original) {
      var quote = el("div", "msg-quote");
      quote.appendChild(el("div", "quote-name", original.senderId === me ? "You" : nameOf(original.senderId)));
      quote.appendChild(el("div", "quote-text", clip(previewOf(original), 90)));
      quote.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var target = msgsEl.querySelector('[data-id="' + original.id + '"]');
        if (!target) return;
        target.scrollIntoView({ block: "center", behavior: "smooth" });
        target.classList.add("flash");
        setTimeout(function () { target.classList.remove("flash"); }, 1200);
      });
      b.appendChild(quote);
    }

    if (m.img.length) b.appendChild(photosNode(m));
    if (m.text) {
      var body = el("div", "msg-text");
      body.appendChild(richText(m.text, mre));
      b.appendChild(body);
    }

    var meta = el("div", "msg-meta");
    if (m.editedAt) meta.appendChild(el("span", "", "edited"));
    meta.appendChild(el("span", "", m.sentAt ? clock(m.sentAt) : ""));
    if (mine) {
      if (m.uploading) {
        meta.appendChild(el("span", "", "…"));
      } else if (room.kind === "u") {
        meta.appendChild(tickNode(tickOf(m)));
      } else {
        meta.appendChild(tickNode(m.seenBy.filter(function (s) { return s !== me; }).length ? 3 : 1));
      }
    }
    b.appendChild(meta);

    b.addEventListener("click", function (ev) {
      if (ev.target.closest("a") || m.uploading) return;
      showMessageSheet(m);
    });
    row.appendChild(b);
    return row;
  }

  function renderRoom(force) {
    if (!room) return;
    var nearBottom = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 140;
    var list = roomMessages();
    var byId = {};
    list.forEach(function (m) { byId[m.id] = m; });
    var mre = mentionRegex();
    var frag = document.createDocumentFragment();
    var lastDay = -1;
    list.forEach(function (m) {
      var stamp = m.sentAt > 0 ? m.sentAt : Date.now();
      var day = startOfDay(stamp);
      if (day !== lastDay) {
        lastDay = day;
        frag.appendChild(el("div", "msg-day", dayLabel(stamp)));
      }
      frag.appendChild(bubble(m, byId, mre));
    });
    if (!list.length) {
      frag.appendChild(el("div", "room-hint", room.kind === "g" ? "No messages yet. Start the conversation." : "No messages yet. Say hello!"));
    }
    var previous = msgsEl.scrollTop;
    clear(msgsEl);
    msgsEl.appendChild(frag);
    msgsEl.scrollTop = force || nearBottom ? msgsEl.scrollHeight : previous;
  }

  function markSeen() {
    if (!roomVisible() || !rtdb) return;
    var list = roomMessages();
    var updates = {};
    var ids = [];
    var ref;
    if (room.kind === "u") {
      var chatId = sharedChatId(room.id);
      if (!chatId) return;
      ref = rtdb.ref("chats/" + chatId);
      list.forEach(function (m) {
        if (m.senderId === me || m.isSeen || m.uploading || marking[m.id]) return;
        updates[m.id + "/isSeen"] = true;
        updates[m.id + "/isDelivered"] = true;
        marking[m.id] = true;
        ids.push(m.id);
      });
    } else {
      ref = rtdb.ref("groupChats/" + room.id);
      list.forEach(function (m) {
        if (m.senderId === me || m.seenBy.indexOf(me) !== -1 || m.uploading || marking[m.id]) return;
        updates[m.id + "/isSeen/" + me] = true;
        marking[m.id] = true;
        ids.push(m.id);
      });
    }
    if (!ids.length) return;
    var done = function () { ids.forEach(function (id) { delete marking[id]; }); };
    ref.update(updates).then(done, done);
  }

  function openRoom(kind, id, mode) {
    if (!id || (kind === "u" && id === me)) return;
    var key = (kind === "g" ? "g:" : "u:") + id;
    if (room && room.key === key) return;
    room = { kind: kind, id: id, key: key };
    resetCompose();
    roomEl.hidden = false;
    var state = { tab: "chats", chat: key };
    var url = "/chats/?" + (kind === "g" ? "g=" : "u=") + encodeURIComponent(id);
    if (mode === "push") history.pushState(state, "", url);
    else if (mode === "replace") history.replaceState(state, "", url);
    if (prefs.unread[key]) {
      delete prefs.unread[key];
      savePrefs();
    } else {
      postPrefs();
    }
    avatarSig = "";
    renderRoomHead();
    renderRoom(true);
    markSeen();
    scheduleRender();
  }

  function closeRoom() {
    if (!room) return;
    room = null;
    resetCompose();
    roomEl.hidden = true;
    closeSheet();
    postPrefs();
    scheduleRender();
  }

  function exitRoom() {
    if (!room) return;
    if (history.state && history.state.chat) {
      history.back();
    } else {
      closeRoom();
      history.replaceState({ tab: "chats" }, "", "/chats/");
    }
  }

  function onPop(e) {
    var st = e.state;
    if (st && st.chat) {
      var key = String(st.chat);
      openRoom(key.charAt(0) === "g" ? "g" : "u", key.slice(2), "none");
    } else if (room) {
      closeRoom();
    }
  }

  function showTab() {
    if (viewEl && !viewEl.classList.contains("active")) {
      var nav = document.querySelector('.nav-item[data-view="chats"]');
      if (nav) nav.click();
    }
  }

  function openFromQuery(query) {
    var p = new URLSearchParams(query || "");
    var kind = p.get("g") ? "g" : p.get("u") ? "u" : "";
    var id = p.get("g") || p.get("u") || "";
    if (!kind) return;
    showTab();
    openRoom(kind, id, "push");
  }

  function onWorker(e) {
    if (e.data && e.data.type === "openchat") openFromQuery(e.data.query);
  }

  function resetCompose() {
    pending.forEach(function (it) { revoke(it.preview); });
    pending = [];
    replying = null;
    editing = null;
    inputEl.value = "";
    autosize();
    renderBar();
    renderPreview();
    hideMention();
    updateSend();
  }

  function autosize() {
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(inputEl.scrollHeight, 140) + "px";
  }

  function updateSend() {
    sendBtn.classList.toggle("on", !!inputEl.value.trim() || pending.length > 0);
  }

  function renderBar() {
    if (editing) {
      barEl.hidden = false;
      barTitleEl.textContent = "Edit message";
      barTextEl.textContent = clip(editing.text, 80);
    } else if (replying) {
      barEl.hidden = false;
      barTitleEl.textContent = "Replying to " + (replying.senderId === me ? "yourself" : nameOf(replying.senderId));
      barTextEl.textContent = clip(previewOf(replying), 80);
    } else {
      barEl.hidden = true;
    }
  }

  function cancelBar() {
    editing = null;
    replying = null;
    inputEl.value = "";
    autosize();
    renderBar();
    updateSend();
  }

  function renderPreview() {
    clear(previewEl);
    previewEl.hidden = pending.length === 0;
    pending.forEach(function (it) {
      var box = el("div", "pv");
      var img = el("img");
      img.alt = "";
      img.src = it.preview;
      box.appendChild(img);
      var remove = el("button", "pv-x");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove photo");
      remove.appendChild(icon("close"));
      remove.addEventListener("click", function () {
        pending = pending.filter(function (p) { return p.id !== it.id; });
        revoke(it.preview);
        renderPreview();
        updateSend();
      });
      box.appendChild(remove);
      previewEl.appendChild(box);
    });
  }

  function startReply(m) {
    editing = null;
    replying = m;
    inputEl.value = "";
    autosize();
    renderBar();
    updateSend();
    inputEl.focus();
  }

  function beginEdit(m) {
    replying = null;
    editing = m;
    pending.forEach(function (it) { revoke(it.preview); });
    pending = [];
    renderPreview();
    inputEl.value = m.text;
    autosize();
    renderBar();
    updateSend();
    inputEl.focus();
  }

  function hideMention() {
    mentionEl.hidden = true;
    clear(mentionEl);
  }

  function updateMention() {
    if (!room || room.kind !== "g" || !groups[room.id]) {
      hideMention();
      return;
    }
    var caret = inputEl.selectionStart;
    var before = inputEl.value.slice(0, caret);
    var m = /(^|\s)@([^\s@]*)$/.exec(before);
    if (!m) {
      hideMention();
      return;
    }
    var q = m[2].toLowerCase();
    var matches = groups[room.id].uid.filter(function (uid) {
      var u = users[uid];
      if (uid === me || !u || !u.fullName) return false;
      if (!q) return true;
      return u.fullName.toLowerCase().split(/\s+/).some(function (w) { return w.indexOf(q) === 0; });
    }).slice(0, 6);
    clear(mentionEl);
    if (!matches.length) {
      mentionEl.hidden = true;
      return;
    }
    matches.forEach(function (uid) {
      var u = users[uid];
      var b = el("button", "mention-item");
      b.type = "button";
      b.appendChild(avatarNode(u.fullName, u.profileImageUrl, "sm"));
      b.appendChild(el("span", "", u.fullName));
      b.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
      b.addEventListener("click", function () {
        var start = caret - m[2].length - 1;
        var insert = "@" + u.fullName + " ";
        inputEl.value = inputEl.value.slice(0, start) + insert + inputEl.value.slice(caret);
        var pos = start + insert.length;
        inputEl.setSelectionRange(pos, pos);
        hideMention();
        autosize();
        updateSend();
        inputEl.focus();
      });
      mentionEl.appendChild(b);
    });
    mentionEl.hidden = false;
  }

  function resizeImage(file) {
    var source = window.createImageBitmap
      ? createImageBitmap(file, { imageOrientation: "from-image" })
      : Promise.reject(new Error("unsupported"));
    return source.then(function (bmp) {
      var scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
      var w = Math.max(1, Math.round(bmp.width * scale));
      var h = Math.max(1, Math.round(bmp.height * scale));
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bmp, 0, 0, w, h);
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) { resolve(blob || file); }, "image/jpeg", 0.85);
      });
    }).catch(function () {
      return file;
    });
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || "").split(",")[1] || ""); };
      reader.onerror = function () { reject(new Error("Could not read image")); };
      reader.readAsDataURL(blob);
    });
  }

  function uploadImage(blob) {
    var user = auth.currentUser;
    if (!user) return Promise.reject(new Error("Please log in again"));
    return Promise.all([blobToBase64(blob), user.getIdToken()]).then(function (parts) {
      if (!parts[0]) throw new Error("Empty image");
      return fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + parts[1] },
        body: JSON.stringify({ image: parts[0] })
      });
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data || !data.url) throw new Error((data && data.error) || "Upload failed");
        return data.url;
      });
    });
  }

  function addFiles(fileList) {
    if (editing) return;
    var files = Array.prototype.slice.call(fileList || []).filter(function (f) { return /^image\//.test(f.type); });
    if (!files.length) {
      toast("Please choose image files.");
      return;
    }
    var left = MAX_PHOTOS - pending.length;
    if (left <= 0) {
      toast("You can send up to " + MAX_PHOTOS + " photos.");
      return;
    }
    files = files.slice(0, left);
    Promise.all(files.map(resizeImage)).then(function (blobs) {
      var big = 0;
      blobs.forEach(function (blob) {
        if (pending.length >= MAX_PHOTOS) return;
        if (blob.size > MAX_BLOB_BYTES) {
          big++;
          return;
        }
        pending.push({ id: nextPhotoId++, blob: blob, preview: URL.createObjectURL(blob) });
      });
      if (big) toast(big === 1 ? "One photo was too large and was skipped." : big + " photos were too large and were skipped.");
      renderPreview();
      updateSend();
    });
  }

  function newMessageId() {
    return rtdb.ref("chats").push().key;
  }

  function notifySent(kind, id, msgId) {
    if (!window.Notify) return;
    if (kind === "g") Notify.groupMessage(id, msgId);
    else Notify.message(id, msgId);
  }

  function deliver(target, msgId, text, urls, sentAt, replyId) {
    if (target.kind === "g") {
      var seen = {};
      seen[me] = true;
      var gdata = {
        messageId: msgId,
        senderId: me,
        text: text,
        img: urls,
        replyTo: replyId || "",
        isSeen: seen,
        sentAt: sentAt,
        createdAt: sentAt
      };
      return rtdb.ref("groupChats/" + target.id + "/" + msgId).set(gdata).then(function () {
        notifySent("g", target.id, msgId);
      });
    }

    var existing = sharedChatId(target.id);
    var isNew = !existing;
    var chatId = existing || newId("ids");
    var data = {
      senderId: me,
      text: text,
      img: urls,
      imgUrl: urls[0] || "",
      isSeen: false,
      isDelivered: false,
      sentAt: sentAt
    };
    if (replyId) data.replyTo = replyId;
    var ref = rtdb.ref("chats/" + chatId + "/" + msgId);

    if (!isNew) {
      return ref.set(data).then(function () {
        notifySent("u", chatId, msgId);
      });
    }

    pendingChats[target.id] = chatId;
    attach(chatId);
    var batch = fs.batch();
    batch.update(fs.doc("users/" + me), { chats: FieldValue.arrayUnion(chatId) });
    batch.update(fs.doc("users/" + target.id), { chats: FieldValue.arrayUnion(chatId) });
    return Promise.all([ref.set(data), batch.commit()]).then(function () {
      notifySent("u", chatId, msgId);
    }).catch(function (err) {
      ref.remove().catch(noop);
      detach(chatId);
      delete direct[chatId];
      delete pendingChats[target.id];
      throw err;
    });
  }

  function failSend() {
    toast("Message failed to send");
    scheduleRender();
  }

  function send() {
    if (!room) return;
    if (editing) {
      applyEdit();
      return;
    }
    var text = inputEl.value.trim();
    if (!text && !pending.length) return;
    var target = { kind: room.kind, id: room.id, key: room.key };
    var replyId = replying ? replying.id : "";
    var items = pending.slice();
    var msgId = newMessageId();
    var sentAt = Date.now();

    pending = [];
    replying = null;
    inputEl.value = "";
    autosize();
    renderBar();
    renderPreview();
    updateSend();
    hideMention();

    if (!items.length) {
      deliver(target, msgId, text, [], sentAt, replyId).catch(failSend);
      renderRoom(true);
      return;
    }

    var entry = {
      key: target.key,
      msg: {
        id: msgId,
        senderId: me,
        text: text,
        img: items.map(function (it) { return it.preview; }),
        isSeen: false,
        seenBy: [],
        isDelivered: false,
        sentAt: sentAt,
        replyTo: replyId,
        editedAt: 0,
        uploading: true
      }
    };
    outgoing.push(entry);
    renderRoom(true);

    Promise.all(items.map(function (it) { return uploadImage(it.blob); })).then(function (urls) {
      entry.msg.uploading = false;
      renderRoom(false);
      return deliver(target, msgId, text, urls, sentAt, replyId);
    }).then(function () {
      setTimeout(function () { dropOutgoing(msgId); }, 4000);
    }).catch(function (err) {
      dropOutgoing(msgId);
      renderRoom(false);
      toast(err && err.message ? "Upload failed: " + err.message : "Message failed to send");
    });
  }

  function applyEdit() {
    var edit = editing;
    var text = inputEl.value.trim();
    if (!text) {
      toast("Message can't be empty");
      return;
    }
    if (text === edit.text) {
      cancelBar();
      return;
    }
    if (Date.now() - edit.sentAt > EDIT_MS) {
      toast("Edit time is over");
      cancelBar();
      return;
    }
    var ref = msgRef(edit.id);
    if (!ref) return;
    ref.update({ text: text, editedAt: Date.now() }).catch(function () { toast("Failed to edit message"); });
    cancelBar();
  }

  function deleteEveryone(m) {
    var ref = msgRef(m.id);
    if (!ref) return;
    if ((replying && replying.id === m.id) || (editing && editing.id === m.id)) cancelBar();
    ref.remove().catch(function () { toast("Failed to delete message"); });
  }

  function forwardMessage(m) {
    var items = [];
    Object.keys(groups).forEach(function (id) {
      items.push({ id: "g:" + id, name: groups[id].name || "Group", photo: groups[id].profileUrl, sub: "Group", grp: true });
    });
    Object.keys(users).filter(function (u) { return u !== me; }).map(userItem).sort(byName).forEach(function (it) {
      items.push({ id: "u:" + it.id, name: it.name, photo: it.photo, sub: it.sub });
    });
    pickerSheet({
      title: "Forward to",
      items: items,
      confirm: "Send",
      onDone: function (keys) {
        keys.forEach(function (key) {
          var target = { kind: key.charAt(0), id: key.slice(2) };
          deliver(target, newMessageId(), m.text, m.img, Date.now(), "").catch(failSend);
        });
        toast("Forwarded");
      }
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("Copied"); }, function () { toast("Could not copy"); });
      return;
    }
    toast("Could not copy");
  }

  function showMessageSheet(m) {
    var mine = m.senderId === me;
    var age = Date.now() - m.sentAt;
    var panel = openSheet();
    panel.appendChild(el("div", "sheet-title", mine ? "You" : nameOf(m.senderId)));
    var preview = m.text || (m.img.length ? "📷 " + (m.img.length === 1 ? "Photo" : m.img.length + " photos") : "");
    if (preview) panel.appendChild(el("div", "sheet-sub", clip(preview, 140)));
    addAction(panel, "reply", "Reply", function () { startReply(m); });
    if (m.text) addAction(panel, "copy", "Copy", function () { copyText(m.text); });
    if (m.text || m.img.length) addAction(panel, "forward", "Forward", function () { forwardMessage(m); });
    if (mine && m.text && age <= EDIT_MS) addAction(panel, "edit", "Edit", function () { beginEdit(m); });
    if (room.kind === "u") {
      addAction(panel, "trash", "Delete for you", function () {
        prefs.hidden[m.id] = true;
        if ((replying && replying.id === m.id) || (editing && editing.id === m.id)) cancelBar();
        savePrefs();
        renderRoom(false);
        scheduleRender();
      });
    }
    if (mine && age <= DELETE_MS) {
      addAction(panel, "trash", "Delete for everyone", function () {
        confirmSheet("Delete permanently?", room.kind === "g" ? "This message will be removed for everyone in the group." : "This message will be removed for both of you.", "Delete", function () {
          deleteEveryone(m);
        });
      }, true);
    }
    if (room.kind === "g" && mine) {
      var others = m.seenBy.filter(function (s) { return s !== me; });
      if (others.length) {
        panel.appendChild(el("div", "sheet-label", "Seen by"));
        var list = el("div", "member-list");
        others.forEach(function (uid) {
          var u = users[uid];
          var row = el("div", "member-row");
          row.appendChild(avatarNode(nameOf(uid), u ? u.profileImageUrl : "", "sm"));
          row.appendChild(el("span", "pick-name", nameOf(uid)));
          list.appendChild(row);
        });
        panel.appendChild(list);
      }
    }
  }

  function showLight() {
    lbImg.src = light.list[light.index] || "";
    lightEl.classList.toggle("single", light.list.length < 2);
    lightEl.hidden = false;
  }

  function openPhotos(list, index) {
    light = { list: list.slice(), index: index };
    showLight();
  }

  function stepLight(delta) {
    if (light.list.length < 2) return;
    light.index = (light.index + delta + light.list.length) % light.list.length;
    showLight();
  }

  function closeLight() {
    lightEl.hidden = true;
    lbImg.removeAttribute("src");
  }

  function tick() {
    var cutoff = Date.now() - EXPIRY_MS;
    var ids = {};
    Object.keys(direct).forEach(function (id) {
      var e = direct[id];
      Object.keys(e.msgs).forEach(function (k) {
        var m = e.msgs[k];
        if (m.sentAt > 0 && m.sentAt < cutoff) delete e.msgs[k];
        else ids[k] = true;
      });
      if (e.query) purgeServer(id);
    });
    if (usersLoaded) {
      var dirty = false;
      Object.keys(prefs.hidden).forEach(function (k) {
        if (!ids[k]) {
          delete prefs.hidden[k];
          dirty = true;
        }
      });
      if (dirty) writeJson(prefsKey(), prefs);
    }
    changed();
  }

  function onVisibility() {
    postPrefs();
    scheduleRender();
  }

  function bindUi() {
    chipsEl.addEventListener("click", function (ev) {
      var chip = ev.target.closest(".chat-chip");
      if (!chip) return;
      filter = chip.getAttribute("data-filter");
      Array.prototype.forEach.call(chipsEl.children, function (c) { c.classList.toggle("active", c === chip); });
      renderList();
    });
    searchEl.addEventListener("input", function () {
      term = searchEl.value;
      renderList();
    });
    newGroupBtn.addEventListener("click", createGroup);

    document.getElementById("roomBack").addEventListener("click", exitRoom);
    document.getElementById("roomWho").addEventListener("click", showInfo);
    document.getElementById("roomMenu").addEventListener("click", roomMenu);
    document.getElementById("roomBarClose").addEventListener("click", cancelBar);
    document.getElementById("roomAttach").addEventListener("click", function () {
      if (!editing) fileEl.click();
    });
    fileEl.addEventListener("change", function () {
      addFiles(fileEl.files);
      fileEl.value = "";
    });
    sendBtn.addEventListener("click", send);

    inputEl.addEventListener("input", function () {
      autosize();
      updateSend();
      updateMention();
    });
    inputEl.addEventListener("click", updateMention);
    inputEl.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && !window.matchMedia("(pointer: coarse)").matches) {
        ev.preventDefault();
        send();
      }
    });
    inputEl.addEventListener("blur", function () { setTimeout(hideMention, 150); });

    sheetEl.addEventListener("click", function (ev) {
      if (ev.target === sheetEl) closeSheet();
    });

    document.getElementById("lbClose").addEventListener("click", closeLight);
    document.getElementById("lbPrev").addEventListener("click", function () { stepLight(-1); });
    document.getElementById("lbNext").addEventListener("click", function () { stepLight(1); });
    lightEl.addEventListener("click", function (ev) {
      if (ev.target === lightEl) closeLight();
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        if (!lightEl.hidden) closeLight();
        else if (!sheetEl.hidden) closeSheet();
        else if (room) exitRoom();
      } else if (!lightEl.hidden && ev.key === "ArrowLeft") {
        stepLight(-1);
      } else if (!lightEl.hidden && ev.key === "ArrowRight") {
        stepLight(1);
      }
    });
  }

  function start(user) {
    if (started || !user) return;
    started = true;
    me = user.uid;
    if (!rtdb) {
      emptyEl.hidden = false;
      emptyEl.textContent = "Chat is not available right now.";
      return;
    }
    loadLocal();
    bindUi();
    fs.collection("users").onSnapshot(onUsers, function () {});
    listenGroups();
    setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("popstate", onPop);
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", onWorker);
    renderList();
    postPrefs();

    var params = new URLSearchParams(location.search);
    var kind = params.get("g") ? "g" : params.get("u") ? "u" : "";
    if (kind && /^\/chats\/?$/.test(location.pathname)) {
      history.replaceState({ tab: "chats" }, "", "/chats/");
      openRoom(kind, params.get("g") || params.get("u"), "push");
    }
  }

  function show() {
    scheduleRender();
    postPrefs();
  }

  window.Tabs = window.Tabs || {};
  window.Tabs.chats = { start: start, show: show };
})();