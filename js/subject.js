(function () {
  var css = document.createElement("style");
  css.textContent = ".au{background:#e8f0fd;color:#0c1f4a;min-height:100vh}.au-head{display:flex;gap:14px;align-items:center;padding:20px;background:linear-gradient(#fff,#e8f0fd)}.au-head h1{font-size:28px}.au-head p{font-size:14px;color:#8a94ad}.au-back{width:46px;height:46px;border:0;border-radius:50%;background:#fff;font-size:22px;color:#0c1f4a}.au-sheet{background:#fff;border-radius:32px 32px 0 0;padding:20px 20px 120px;min-height:75vh;display:flex;flex-direction:column;gap:12px}.au-card{display:flex;align-items:center;gap:16px;width:100%;border:0;border-radius:24px;background:#f3f7ff;padding:16px;text-align:left;font:inherit;color:inherit;cursor:pointer}.au-card i{width:52px;height:52px;border-radius:12px;background:#e8f0fd;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:24px}.au-card span{flex:1;min-width:0}.au-card b{display:block;font-size:17px}.au-card small{font-size:14px;color:#8a94ad}";
  document.head.appendChild(css);

  var list = null;
  var listeners = [];
  var watching = false;

  function subjects(cb) {
    listeners.push(cb);
    if (list) cb(list);
    if (watching) return;
    watching = true;
    colWatch("subjects", function (snap) {
      var data = snap.val() || {};
      list = Object.keys(data).filter(function (id) {
        return data[id].calendarOnly !== true;
      }).map(function (id) {
        var d = data[id];
        return { name: String(d.name || "").trim() || id, order: typeof d.order === "number" ? d.order : 1000 };
      }).sort(function (a, b) {
        return a.order - b.order || a.name.localeCompare(b.name);
      }).map(function (s) { return s.name; });
      list = Array.from(new Set(list));
      if (!list.length) list = SUBJECTS.slice();
      listeners.forEach(function (f) { f(list); });
    }, function () {
      watching = false;
      listeners.forEach(function (f) { f(SUBJECTS.slice(), "Couldn't load subjects."); });
    });
  }

  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  var BOOK = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#1e2a78" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4,5.5C4,4.67 4.67,4 5.5,4H10.5C12.43,4 14,5.57 14,7.5V20C13.16,19.37 12.12,19 11,19H5.5C4.67,19 4,18.33 4,17.5Z"/><path d="M20,5.5C20,4.67 19.33,4 18.5,4H13.5C11.57,4 10,5.57 10,7.5V20C10.84,19.37 11.88,19 13,19H18.5C19.33,19 20,18.33 20,17.5Z"/></svg>';

  function screen(target, title, subtitle, rows, onClick, onBack) {
    var page = node("div", "au");
    var head = node("div", "au-head");
    if (onBack) {
      var back = node("button", "au-back", "←");
      back.onclick = onBack;
      head.appendChild(back);
    }
    var text = node("div");
    text.append(node("h1", "", title), node("p", "", subtitle));
    head.appendChild(text);
    var sheet = node("div", "au-sheet");
    rows.forEach(function (r) {
      var card = node("button", "au-card");
      var info = node("span");
      info.append(node("b", "", r.title), node("small", "", r.sub));
      var icon = node("i");
      icon.innerHTML = BOOK;
      card.append(icon, info, node("em", "", "›"));
      card.onclick = function () { onClick(r); };
      sheet.appendChild(card);
    });
    page.append(head, sheet);
    target.replaceChildren(page);
  }

  window.AppUI = { subjects: subjects, screen: screen, node: node };

  var counts = {};
  var watched = {};
  var names = [];
  var error = "";

  function render() {
    screen(document.getElementById("subjectSlot"), "Subjects", error || "All subjects",
      names.map(function (n) {
        var c = counts[n];
        return { title: n, sub: c === undefined ? "" : c + (c === 1 ? " unit" : " units") };
      }),
      function (r) {
        location.href = "/html/unit.html?subjectName=" + encodeURIComponent(r.title) +
          "&subjectKey=" + encodeURIComponent(sanitizeKey(r.title));
      });
  }

  function start() {
    error = "Loading...";
    render();
    subjects(function (next, message) {
      names = next;
      error = message || "";
      names.forEach(function (n) {
        if (watched[n]) return;
        watched[n] = true;
        colWatch(unitsPath(sanitizeKey(n)), function (snap) {
          counts[n] = Object.keys(snap.val() || {}).length;
          render();
        }, function () {});
      });
      render();
    });
  }

  window.Tabs = window.Tabs || {};
  window.Tabs.subject = { start: start };
})();