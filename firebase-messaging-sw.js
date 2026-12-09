var CACHE_NAME = "durbar-push";
var UID_KEY = "/__push_uid";
var PREFS_KEY = "/__chat_prefs";
var ICON = "/favicon.png";
var EVENT_TYPES = ["test", "exam", "school_event", "vacation"];

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", function (event) {
  var data = event.data || {};
  if (data.type === "uid") {
    event.waitUntil(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.put(UID_KEY, new Response(String(data.uid || "")));
      })
    );
    return;
  }
  if (data.type === "chatprefs") {
    var value = JSON.stringify({
      active: typeof data.active === "string" ? data.active : "",
      muted: Array.isArray(data.muted) ? data.muted : []
    });
    event.waitUntil(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.put(PREFS_KEY, new Response(value));
      })
    );
  }
});

function currentUid() {
  return caches.open(CACHE_NAME).then(function (cache) {
    return cache.match(UID_KEY);
  }).then(function (res) {
    return res ? res.text() : "";
  }).catch(function () {
    return "";
  });
}

function chatPrefs() {
  return caches.open(CACHE_NAME).then(function (cache) {
    return cache.match(PREFS_KEY);
  }).then(function (res) {
    return res ? res.json() : null;
  }).then(function (value) {
    return {
      active: value && typeof value.active === "string" ? value.active : "",
      muted: value && Array.isArray(value.muted) ? value.muted : []
    };
  }).catch(function () {
    return { active: "", muted: [] };
  });
}

function appVisible() {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    return list.some(function (client) { return client.visibilityState === "visible"; });
  }).catch(function () {
    return false;
  });
}

function text(value) {
  return typeof value === "string" ? value : "";
}

function buildPost(data, uid) {
  var postId = text(data.postId);
  if (!postId) return null;
  if (data.authorUid && data.authorUid === uid) return null;

  var count = parseInt(data.photoCount, 10) || 0;
  var body = text(data.text).trim();
  if (count > 0) {
    if (body) body += "\n";
    body += count === 1 ? "1 photo" : count + " photos";
  }
  if (!body) body = "added a new post";

  return {
    title: (text(data.authorName) || "Someone") + " posted",
    options: {
      body: body,
      icon: text(data.authorPhotoUrl) || ICON,
      badge: ICON,
      image: text(data.photoUrl) || undefined,
      tag: "post_" + postId,
      data: { url: "/html/comment.html?postId=" + encodeURIComponent(postId) }
    }
  };
}

function buildChat(data, uid, prefs, visible, group) {
  var messageId = text(data.messageId);
  var senderUid = text(data.senderUid);
  var groupId = text(data.groupId);
  if (!messageId) return null;
  if (group ? !groupId : !senderUid) return null;
  if (senderUid && senderUid === uid) return null;
  if (data.toUid && data.toUid !== uid) return null;

  var key = group ? "g:" + groupId : "u:" + senderUid;
  if (prefs.muted.indexOf(key) !== -1) return null;
  if (visible && prefs.active === key) return null;

  var count = parseInt(data.photoCount, 10) || 0;
  var body = text(data.text).trim();
  if (!body && count > 0) body = count === 1 ? "Photo" : count + " photos";
  if (!body) body = "New message";

  var sender = text(data.senderName) || "Someone";
  var query = group ? "g=" + encodeURIComponent(groupId) : "u=" + encodeURIComponent(senderUid);

  return {
    title: group ? (text(data.groupName) || "Group") : sender,
    options: {
      body: group ? sender + ": " + body : body,
      icon: (group ? text(data.groupPhotoUrl) : text(data.senderPhotoUrl)) || ICON,
      badge: ICON,
      image: text(data.photoUrl) || undefined,
      tag: "chat_" + key,
      renotify: true,
      data: { url: "/chats/?" + query, chat: query }
    }
  };
}

function buildNote(data) {
  var noteId = text(data.noteId);
  var subject = text(data.subjectKey) || text(data.subject);
  if (!noteId || !subject) return null;

  var title = text(data.title).trim();
  var unitId = text(data.unitId);
  var url = unitId
    ? "/html/notes.html?unitId=" + encodeURIComponent(unitId) + "&subjectKey=" + encodeURIComponent(subject)
    : "/#subject";

  return {
    title: subject.replace(/_/g, " "),
    options: {
      body: title ? "New notes added: " + title : "New notes added",
      icon: ICON,
      badge: ICON,
      tag: "note_" + subject + "_" + unitId + "_" + noteId,
      data: { url: url }
    }
  };
}

function buildEvent(data) {
  var eventId = text(data.eventId);
  if (!eventId || EVENT_TYPES.indexOf(text(data.eventType)) === -1) return null;

  var title = text(data.title).trim();
  var body = text(data.text).trim();
  if (title) body = body ? title + " \u2022 " + body : title;

  return {
    title: text(data.heading) || "New event",
    options: {
      body: body,
      icon: ICON,
      badge: ICON,
      image: text(data.photoUrl) || undefined,
      tag: "event_" + eventId,
      data: { url: "/calendar/" }
    }
  };
}

function build(data, uid, prefs, visible) {
  switch (data.type) {
    case "post": return buildPost(data, uid);
    case "message": return buildChat(data, uid, prefs, visible, false);
    case "groupMessage": return buildChat(data, uid, prefs, visible, true);
    case "note": return buildNote(data);
    case "event": return buildEvent(data);
    default: return null;
  }
}

function discard() {
  return self.registration.showNotification("Durbar", {
    tag: "durbar-silent",
    silent: true
  }).then(function () {
    return self.registration.getNotifications({ tag: "durbar-silent" });
  }).then(function (list) {
    list.forEach(function (item) { item.close(); });
  });
}

self.addEventListener("push", function (event) {
  var payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = {};
  }
  var data = payload && payload.data ? payload.data : {};

  event.waitUntil(
    Promise.all([currentUid(), chatPrefs(), appVisible()]).then(function (parts) {
      var shown = parts[0] ? build(data, parts[0], parts[1], parts[2]) : null;
      if (!shown) return discard();
      return self.registration.showNotification(shown.title, shown.options);
    })
  );
});

function shellClient(list) {
  for (var i = 0; i < list.length; i++) {
    var path = new URL(list[i].url).pathname;
    if (/^\/(home|subject|chats|mock|calendar)\/?$/.test(path) && "focus" in list[i]) return list[i];
  }
  return null;
}

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var info = event.notification.data || {};
  var url = info.url ? info.url : "/";
  var target = new URL(url, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      if (info.chat) {
        var shell = shellClient(list);
        if (shell) {
          return shell.focus().then(function () {
            shell.postMessage({ type: "openchat", query: info.chat });
          });
        }
      }
      for (var i = 0; i < list.length; i++) {
        if (list[i].url === target && "focus" in list[i]) return list[i].focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return null;
    })
  );
});