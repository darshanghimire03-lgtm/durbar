var APP_CACHE = "durbar-app-v1";
var MEDIA_CACHE = "durbar-media-v1";
var MEDIA_LIMIT = 300;

var LIB_HOSTS = ["www.gstatic.com", "cdn.jsdelivr.net", "cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"];

function group(folder, names) {
  return names.split(" ").map(function (name) { return "/src/" + folder + "/" + name; });
}

var PAGES = ["/", "/index.html", "/auth.html", "/offline.html", "/favicon.png", "/manifest.webmanifest", "/firebase-config.js"].concat(
  group("shared/components", "header.html navigation.html"),
  group("shared/services", "pwa.js shell.js img-fix.js index.js"),
  group("shared/styles", "index.css sidebar.css app-screens.css pages.css"),
  group("features/ai", "models-sheet.html models-sheet.css models-sheet.js ai.html ai.css ai-fab.css ai.js"),
  group("features/profile", "setting.html setting.js setting.css profile.html profile.css profile.js personal.html p&s.html account.html account.css account.js"),
  group("features/notifications", "notifications.html notifications.js push.js notify.js"),
  group("features/feed", "home.html post-item.html post.js photo.html photo.css photo.js comment.html comment.css comment.js add-post.html add-post.css add-post.js post-options.css post-options.js post-options-sheet.html"),
  group("features/calendar", "calendar.html calendar.css calendar.js add-event.html add-event.css add-event.js"),
  group("features/study", "subject.html subject.js unit.html unit.css unit.js notes.html notes.css notes.js pdf.html pdf.css pdf.js add-unit.html add-unit.css add-unit.js add-notes.html add-notes.css add-notes.js"),
  group("features/mocks", "mock.html mock.js mocks.css sets.html sets.js questions.html questions.js test.html test.js rank.html add-mock.html common.js")
);

var LIBS = ["app", "auth", "firestore", "database", "messaging"].map(function (name) {
  return "https://www.gstatic.com/firebasejs/9.23.0/firebase-" + name + "-compat.js";
});

function usable(response) {
  return response && (response.status === 200 || response.type === "opaque");
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(APP_CACHE).then(function (cache) {
      return Promise.all(PAGES.concat(LIBS).map(function (url) {
        var options = url.charAt(0) === "/" ? { cache: "reload" } : { mode: "no-cors" };
        return fetch(url, options).then(function (response) {
          if (usable(response) && !response.redirected) return cache.put(url, response);
        }).catch(function () {});
      }));
    })
  );
});

function store(name, request, response) {
  return caches.open(name).then(function (cache) {
    return cache.put(request, response).then(function () {
      if (name !== MEDIA_CACHE) return;
      return cache.keys().then(function (keys) {
        if (keys.length > MEDIA_LIMIT) return cache.delete(keys[0]);
      });
    });
  }).catch(function () {});
}

function download(event, name) {
  return fetch(event.request).then(function (response) {
    var skip = event.request.mode === "navigate" && response.redirected;
    if (usable(response) && !skip) event.waitUntil(store(name, event.request, response.clone()));
    return response;
  });
}

function offlinePage(request) {
  return caches.match(request, { ignoreSearch: true }).then(function (hit) {
    if (hit) return hit;
    if (request.mode !== "navigate") return Response.error();
    var path = new URL(request.url).pathname;
    var shell = /^\/(home|subject|rank|mock|calendar)\/?$/.test(path);
    return caches.match(shell ? "/index.html" : "/offline.html");
  });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  var url = new URL(request.url);
  var own = url.origin === self.location.origin;
  if (own && url.pathname.indexOf("/api/") === 0) return;

  var media = !own && (request.destination === "image" || /\.pdf$/i.test(url.pathname));
  var lib = !own && LIB_HOSTS.indexOf(url.hostname) !== -1;
  if (!own && !media && !lib) return;

  event.stopImmediatePropagation();

  if (own) {
    event.respondWith(download(event, APP_CACHE).catch(function () { return offlinePage(request); }));
    return;
  }

  event.respondWith(
    caches.match(request).then(function (hit) {
      return hit || download(event, lib ? APP_CACHE : MEDIA_CACHE);
    })
  );
});