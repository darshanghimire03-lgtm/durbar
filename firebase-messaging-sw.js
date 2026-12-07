var CACHE_NAME = "durbar-push";
var UID_KEY = "/__push_uid";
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
  if (data.type !== "uid") return;
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.put(UID_KEY, new Response(String(data.uid || "")));
    })
  );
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

function build(data, uid) {
  switch (data.type) {
    case "post": return buildPost(data, uid);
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
    currentUid().then(function (uid) {
      var shown = uid ? build(data, uid) : null;
      if (!shown) return discard();
      return self.registration.showNotification(shown.title, shown.options);
    })
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var url = event.notification.data && event.notification.data.url ? event.notification.data.url : "/";
  var target = new URL(url, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].url === target && "focus" in list[i]) return list[i].focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return null;
    })
  );
});