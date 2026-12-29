(function () {
  var BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="#1e2a78" stroke-width="1.8" stroke-linejoin="round"><path d="M4 5.5C4 4.7 4.7 4 5.5 4h5C12.4 4 14 5.6 14 7.5V20c-.8-.6-1.9-1-3-1H5.5c-.8 0-1.5-.7-1.5-1.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5h-5C11.6 4 10 5.6 10 7.5V20c.8-.6 1.9-1 3-1h5.5c.8 0 1.5-.7 1.5-1.5z"/></svg>';

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function add(parent) {
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]);
    return parent;
  }

  function html(tag, cls, markup) {
    var n = h(tag, cls);
    n.innerHTML = markup;
    return n;
  }

  function btn(cls, text, fn) {
    var b = h("button", cls, text);
    b.type = "button";
    b.onclick = fn;
    return b;
  }

  function values(o) {
    return Array.isArray(o) ? o : Object.values(o || {});
  }

  function toast(message) {
    var t = h("div", "mk-toast show", message);
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  function header(title, sub, onBack) {
    var head = h("div", "mk-hdr");
    if (onBack) {
      var back = btn("mk-round", "", onBack);
      back.innerHTML = '<svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
      back.setAttribute("aria-label", "Back");
      head.appendChild(back);
    }
    return add(head, add(h("div", "mk-head"), h("b", "", title), h("small", "", sub)));
  }

  function list(root, title, sub, rows, onClick, onBack, extra) {
    var box = h("div", "mk-list");
    rows.forEach(function (r) {
      var card = h("div", "mk-card");
      card.onclick = function () { onClick(r); };
      add(card, html("div", "mk-tile", BOOK),
        add(h("div", "mk-txt"), h("div", "mk-name", r.title), h("div", "mk-meta", r.sub)),
        h("span", "mk-meta", "›"));
      box.appendChild(card);
    });
    var head = add(header(title, sub, onBack), extra);
    root.replaceChildren(add(h("div", "mk-screen"), head, add(h("div", "mk-sheet"), box)));
  }

  function dialog(title, onClose) {
    var scrim = h("div", "mk-scrim");
    var card = add(h("div", "mk-dlg"), h("h2", "", title));
    document.body.appendChild(add(scrim, card));
    return {
      card: card,
      close: function () {
        scrim.remove();
        if (onClose) onClose();
      }
    };
  }

  function read(snap) {
    var map = (snap.val() || {}).questions || {};
    return Object.keys(map).sort(function (a, b) { return a - b; }).map(function (k) { return map[k]; }).filter(function (q) {
      return q && q.question && values(q.options).length === 4;
    });
  }

  function path(subject, unitId) {
    return "Mock/" + sanitizeKey(subject) + "/" + unitId + "/questions";
  }

  function professor(run) {
    var done = false;
    auth.onAuthStateChanged(function (user) {
      if (!user) return location.replace("/");
      if (done) return;
      done = true;
      docGet("users/" + user.uid).then(function (snap) {
        var data = snap.val() || {};
        if (String(data.role || "").trim().toLowerCase() !== "professor") return location.replace("/home/");
        run(String(data.assignedSubject || "").trim());
      }).catch(function () { toast("Couldn't load mock tests."); });
    });
  }

  window.MockUI = { BOOK: BOOK, h: h, add: add, html: html, btn: btn, values: values, toast: toast,
    header: header, list: list, dialog: dialog, read: read, path: path, professor: professor };
})();