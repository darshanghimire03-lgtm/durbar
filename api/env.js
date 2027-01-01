const BUNDLE = String.raw`
const firebaseConfig = {};
Object.keys(APP_ENV).forEach(function (key) {
  if (APP_ENV[key]) firebaseConfig[key] = APP_ENV[key];
});

firebase.initializeApp(firebaseConfig);
const fs = firebase.firestore();
const auth = firebase.auth();
const rtdb = typeof firebase.database === "function" && firebaseConfig.databaseURL ? firebase.database() : null;
const FieldPath = firebase.firestore.FieldPath;
const FieldValue = firebase.firestore.FieldValue;

fs.enablePersistence({ synchronizeTabs: true }).catch(function () {});
fs.enablePersistence = function () { return Promise.resolve(); };

auth.onAuthStateChanged(function (user) {
  if (!user || !navigator.onLine) return;
  var net = navigator.connection;
  if (localStorage.getItem("sync_wifi_only") !== "false" && net && net.type === "cellular") return;
  var key = "offline_saved_" + user.uid;
  if (Date.now() - Number(localStorage.getItem(key) || 0) < 1800000) return;

  function save(setting, query) {
    if (setting && localStorage.getItem(setting) === "false") return Promise.resolve();
    return query.get({ source: "server" });
  }

  Promise.all([
    save("sync_posts", fs.collection("posts").orderBy("createdAt", "desc").limit(100)),
    save("sync_notes", fs.collectionGroup("unitItems")),
    save("sync_mock", fs.collection("Mock")),
    save("sync_calendar", fs.collection("calendar")),
    save("", fs.collection("subjects")),
    save("", fs.collection("users")),
    save("", fs.collection("Rank"))
  ]).then(function () {
    localStorage.setItem(key, Date.now());
  }).catch(function () {});
});

function snapOf(value, key) {
  var data = value && typeof value === "object" ? value : null;
  return {
    key: key === undefined ? null : String(key),
    val: function () { return data === null ? (value === undefined ? null : value) : data; },
    exists: function () { return value !== null && value !== undefined; },
    numChildren: function () { return data ? Object.keys(data).length : 0; },
    child: function (k) { return snapOf(data ? data[k] : null, k); },
    forEach: function (cb) {
      if (!data) return false;
      var keys = Object.keys(data);
      for (var i = 0; i < keys.length; i++) {
        if (cb(snapOf(data[keys[i]], keys[i])) === true) return true;
      }
      return false;
    }
  };
}

function docSnap(doc) {
  return snapOf(doc.exists ? doc.data() : null, doc.id);
}

function colSnap(snapshot, name) {
  var out = {};
  snapshot.forEach(function (d) { out[d.id] = d.data(); });
  return snapOf(out, name);
}

function docGet(path) {
  return fs.doc(path).get().then(docSnap);
}

function rtdbGet(path) {
  if (!rtdb) return Promise.reject(new Error("Realtime Database is not configured"));
  return rtdb.ref(path).get().then(function (s) { return snapOf(s.val(), s.key); });
}

function docWatch(path, onSnap, onError) {
  return fs.doc(path).onSnapshot(function (doc) { onSnap(docSnap(doc)); }, onError);
}

function colGet(path, build) {
  var ref = fs.collection(path);
  return (build ? build(ref) : ref).get().then(function (s) { return colSnap(s, path); });
}

function colWatch(path, onSnap, onError, build) {
  var ref = fs.collection(path);
  return (build ? build(ref) : ref).onSnapshot(function (s) { onSnap(colSnap(s, path)); }, onError);
}

function newId(path) {
  return fs.collection(path || "_ids").doc().id;
}

function now() {
  return Date.now();
}

function fieldPathOf(parts) {
  return new FieldPath(...parts.map(String));
}

function nestedValue(parts, value) {
  var out = value;
  for (var i = parts.length - 1; i >= 0; i--) {
    var wrap = {};
    wrap[String(parts[i])] = out;
    out = wrap;
  }
  return out;
}

function setMapEntry(docPath, parts, value) {
  return fs.doc(docPath).set(nestedValue(parts, value), { mergeFields: [fieldPathOf(parts)] });
}

function deleteMapEntry(docPath, parts) {
  return fs.doc(docPath).update(fieldPathOf(parts), FieldValue.delete());
}

const SUBJECTS = [];
const CALENDAR_SUBJECTS = [];
var subjectWatchers = [];
var subjectState = null;
var subjectStop = null;

function publishSubjects(all, calendar, error) {
  SUBJECTS.length = 0;
  CALENDAR_SUBJECTS.length = 0;
  Array.from(new Set(all)).forEach(function (n) { SUBJECTS.push(n); });
  Array.from(new Set(calendar)).forEach(function (n) { CALENDAR_SUBJECTS.push(n); });
  subjectState = { error: error || "" };
  subjectWatchers.forEach(function (f) { f(SUBJECTS.slice(), subjectState.error); });
}

function failSubjects() {
  subjectStop = null;
  publishSubjects([], [], "Couldn't load subjects.");
}

function fallbackSubjects() {
  return Promise.all([colGet("Mock"), fs.collectionGroup("unitItems").get()]).then(function (r) {
    var mocks = r[0].val() || {};
    var names = Object.keys(mocks).map(function (id) { return String(mocks[id].subject || "").trim() || id; });
    r[1].forEach(function (d) { names.push(d.ref.parent.parent.id); });
    var seen = {};
    return names.filter(function (n) {
      var key = n.toLowerCase();
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    }).sort();
  });
}

function watchSubjects(cb) {
  subjectWatchers.push(cb);
  if (subjectState) cb(SUBJECTS.slice(), subjectState.error);
  if (subjectStop) return;
  subjectStop = fs.collection("subjects").onSnapshot(function (snapshot) {
    if (snapshot.empty) {
      if (snapshot.metadata.fromCache) return;
      fallbackSubjects().then(function (names) { publishSubjects(names, names); }, failSubjects);
      return;
    }
    var entries = snapshot.docs.map(function (doc) {
      var d = doc.data();
      return { name: String(d.name || "").trim() || doc.id, order: typeof d.order === "number" ? d.order : 1000, calendarOnly: d.calendarOnly === true };
    }).sort(function (a, b) {
      return a.order - b.order || a.name.localeCompare(b.name);
    });
    var names = function (list) { return list.map(function (e) { return e.name; }); };
    publishSubjects(names(entries.filter(function (e) { return !e.calendarOnly; })), names(entries));
  }, failSubjects);
}

function loadSubjects() {
  return new Promise(function (resolve) {
    var done = false;
    watchSubjects(function () {
      if (done) return;
      done = true;
      resolve(SUBJECTS);
    });
  });
}

const IS_AUTH_PAGE = /^\/((index(\.html)?)|login\/?|signup\/?|signup\/prof\/[A-Za-z0-9]+\/?)?$/.test(location.pathname) || /(^|\/)reset-password(\/(index\.html)?)?$/.test(location.pathname);

function clearDomainSession() {
  return fetch("/api/session", { method: "DELETE", credentials: "same-origin" }).catch(function () {});
}

function saveDomainSession(refreshToken) {
  return fetch("/api/session", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: refreshToken })
  }).catch(function () {});
}

var lastSavedToken = "";
auth.onAuthStateChanged(function (user) {
  if (!user) {
    lastSavedToken = "";
    return;
  }
  if (user.refreshToken === lastSavedToken) return;
  lastSavedToken = user.refreshToken;
  saveDomainSession(user.refreshToken);
});

if (!IS_AUTH_PAGE) {
  document.documentElement.style.visibility = "hidden";
  auth.onAuthStateChanged(function (user) {
    if (user) {
      document.documentElement.style.visibility = "";
      return;
    }
    const here = location.pathname + location.search + location.hash;
    location.replace("/?next=" + encodeURIComponent(here));
  });
}

function logout() {
  return clearDomainSession().then(function () {
    return auth.signOut();
  }).then(function () {
    location.replace("/");
  });
}

function sanitizeKey(rawKey) {
  return rawKey
    .replaceAll(".", "_")
    .replaceAll("#", "_")
    .replaceAll("$", "_")
    .replaceAll("[", "_")
    .replaceAll("]", "_");
}

function unitsPath(subjectKey) {
  return "units/" + sanitizeKey(subjectKey) + "/unitItems";
}

function unitPath(subjectKey, unitId) {
  return unitsPath(subjectKey) + "/" + unitId;
}

function unitsGet(subjectKey) {
  return colGet(unitsPath(subjectKey));
}

function unitGet(subjectKey, unitId) {
  return docGet(unitPath(subjectKey, unitId));
}

function notesGet(subjectKey, unitId) {
  return unitGet(subjectKey, unitId).then(function (snap) {
    var unit = snap.val();
    return snapOf(unit && unit.notes ? unit.notes : null, "notes");
  });
}

function qs(name) {
  return new URLSearchParams(window.location.search).get(name);
}
`;

function readEnv() {
  const projectId = process.env.FIREBASE_PROJECT_ID || "";
  return {
    apiKey: process.env.FIREBASE_API_KEY || "",
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || (projectId ? projectId + ".firebaseapp.com" : ""),
    projectId: projectId,
    databaseURL: process.env.FIREBASE_DATABASE_URL || "https://darbarhigh-4c642-default-rtdb.firebaseio.com",
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "",
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || "",
    appId: process.env.FIREBASE_APP_ID || ""
  };
}

async function readCloudinary() {
  try {
    const readApiConfig = require("./_config");
    const files = (await readApiConfig()).files;
    return { baseUrl: files.baseUrl, cloudName: files.cloudName, uploadPreset: files.preset };
  } catch (e) {
    console.error("config/api read failed", e && e.message);
    return { baseUrl: "", cloudName: "", uploadPreset: "" };
  }
}

module.exports = async function handler(req, res) {
  const env = readEnv();
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");

  const missing = [];
  if (!env.apiKey) missing.push("FIREBASE_API_KEY");
  if (!env.projectId) missing.push("FIREBASE_PROJECT_ID");

  if (missing.length) {
    res.setHeader("Cache-Control", "no-store");
    res.status(500).send("console.error(" + JSON.stringify("Missing Firebase environment variables: " + missing.join(", ")) + ");");
    return;
  }

  const cloud = await readCloudinary();
  res.setHeader("Cache-Control", cloud.cloudName ? "public, max-age=300, s-maxage=300" : "no-store");

  const json = JSON.stringify(env).replace(/</g, "\\u003c");
  const cloudJson = JSON.stringify(cloud).replace(/</g, "\\u003c");
  let out = "window.APP_ENV=" + json + ";window.CLOUDINARY_ENV=" + cloudJson + ";";
  if (String((req.query && req.query.bundle) || "") === "1") {
    out += "\n" + BUNDLE;
  }

  res.status(200).send(out);
};