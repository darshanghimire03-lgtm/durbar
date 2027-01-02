var M = (function () {
  if (window.top === window) location.replace("/?open=mock&page=" + encodeURIComponent(location.pathname + location.search));
  var app = document.getElementById("app");
  var BASE = "/src/features/mocks/";
  var PATHS = {
    book: ["M4,5.5C4,4.67 4.67,4 5.5,4H10.5C12.43,4 14,5.57 14,7.5V20C13.16,19.37 12.12,19 11,19H5.5C4.67,19 4,18.33 4,17.5Z", "M20,5.5C20,4.67 19.33,4 18.5,4H13.5C11.57,4 10,5.57 10,7.5V20C10.84,19.37 11.88,19 13,19H18.5C19.33,19 20,18.33 20,17.5Z"],
    back: ["M20,11H7.83l5.59,-5.59L12,4l-8,8 8,8 1.41,-1.41L7.83,13H20v-2z"],
    next: ["M8.59,16.59L13.17,12L8.59,7.41L10,6l6,6 -6,6z"],
    more: ["M12,8c1.1,0 2,-.9 2,-2s-.9,-2 -2,-2 -2,.9 -2,2 .9,2 2,2zM12,10c-1.1,0 -2,.9 -2,2s.9,2 2,2 2,-.9 2,-2 -.9,-2 -2,-2zM12,16c-1.1,0 -2,.9 -2,2s.9,2 2,2 2,-.9 2,-2 -.9,-2 -2,-2z"],
    arrow: ["M4,11v2h12l-5.5,5.5 1.42,1.42L19.84,12l-7.92,-7.92L10.5,5.5 16,11z"]
  };

  function el(tag, props) {
    var n = Object.assign(document.createElement(tag), props || {});
    n.append.apply(n, [].slice.call(arguments, 2).filter(Boolean));
    return n;
  }
  function text(tag, value, cls) { return el(tag, { textContent: value, className: cls || "" }); }
  function icon(name) {
    var holder = el("span");
    var line = name === "book" ? ' style="fill:none;stroke:currentColor;stroke-width:1.8"' : "";
    holder.innerHTML = '<svg viewBox="0 0 24 24"' + line + ">" + PATHS[name].map(function (d) { return '<path d="' + d + '"/>'; }).join("") + "</svg>";
    return holder.firstChild;
  }
  function button(label, onclick, cls) { return el("button", { type: "button", textContent: label, onclick: onclick, className: cls || "" }); }
  function screen(title, sub, back, nodes) {
    var b = back && el("button", { type: "button", className: "icon", onclick: back, ariaLabel: "Back" }, icon("back"));
    var body = el("section");
    body.append.apply(body, nodes || []);
    app.replaceChildren(el("header", {}, b, el("div", {}, text("h1", title), text("small", sub))), body);
  }
  function tile(title, sub, onclick) {
    return el("button", { type: "button", className: "tile", onclick: onclick },
      el("i", {}, icon("book")), el("span", {}, text("b", title), text("small", sub)), icon("next"));
  }
  function grid(nodes) { var g = el("div", { className: "grid" }); g.append.apply(g, nodes); return g; }
  function go(name, query) { location.href = BASE + name + ".html" + (query ? "?" + new URLSearchParams(query) : ""); }
  function fail() { screen("Mock Tests", "Couldn't load mock tests.", null, [button("Retry", function () { location.reload(); }, "main")]); }
  function subjectDoc(s) { return fs.collection("Mock").doc(sanitizeKey(s)); }
  function questionsDoc(s, u) { return subjectDoc(s).collection(u).doc("questions"); }
  function valid(q) { return q.question && (q.options || []).length === 4 && q.options.every(Boolean) && q.answerIndex >= 0 && q.answerIndex < 4; }
  function read(snap) {
    var map = (snap.data() || {}).questions || {};
    return Object.keys(map).sort(function (a, b) { return a - b; }).map(function (k) { return map[k]; }).filter(valid);
  }
  function photos(list, onclick) {
    var g = el("div", { className: "photos" });
    (list || []).forEach(function (src, i) {
      g.append(el("img", { src: src, alt: "", onclick: function () { if (onclick) onclick(i); } }));
    });
    return g;
  }
  function subjects(isProf) {
    var names, saved, live;
    function draw() {
      if (!names || (!isProf && (!saved || !live))) return;
      var tiles = [];
      names.forEach(function (name) {
        var sub = "Units";
        if (!isProf) {
          var key = sanitizeKey(name), units = saved[key] || {};
          var n = Object.keys(units).filter(function (u) { return units[u] > 0 && live[key + "/" + u]; }).length;
          if (!n) return;
          sub = n + " unit tests";
        }
        tiles.push(tile(name, sub, function () { go("sets", { subject: name }); }));
      });
      screen(isProf ? "Choose subject" : "Mock Tests", isProf ? "Manage mock questions" : "All subjects", null, [grid(tiles)]);
    }
    watchSubjects(function (list, message) {
      if (message && !list.length) return fail();
      names = list;
      draw();
    });
    if (isProf) return;
    fs.collection("Mock").onSnapshot(function (s) {
      saved = {};
      s.forEach(function (d) { saved[d.id] = d.data().units || {}; });
      draw();
    }, fail);
    fs.collectionGroup("unitItems").onSnapshot(function (s) {
      live = {};
      s.forEach(function (d) { live[d.ref.parent.parent.id + "/" + d.id] = true; });
      draw();
    }, fail);
  }
  function start(run) {
    var done = false;
    screen("Mock Tests", "Loading...");
    auth.onAuthStateChanged(function (user) {
      if (!user) return window.top.location.replace("/");
      if (done) return;
      done = true;
      fs.collection("users").doc(user.uid).get().then(function (s) {
        var data = s.data() || {}, q = new URLSearchParams(location.search);
        var isProf = String(data.role || "").trim().toLowerCase() === "professor";
        var assigned = isProf ? String(data.assignedSubject || "").trim() : "";
        run({ isProf: isProf, assigned: assigned, subject: assigned || q.get("subject"), unit: q.get("unit") });
      }).catch(fail);
    });
  }
  return { app: app, BASE: BASE, el: el, text: text, icon: icon, button: button, screen: screen, tile: tile, grid: grid, go: go, fail: fail,
    subjectDoc: subjectDoc, questionsDoc: questionsDoc, valid: valid, read: read, photos: photos, subjects: subjects, start: start };
})();