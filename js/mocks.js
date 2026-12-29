(function () {
  var root, uid = "", role = null, assigned = "", picked = "";
  var names = [], docs = {}, units = {}, watched = {};
  var test = null, ed = null;

  var BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="#1e2a78" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5C4 4.7 4.7 4 5.5 4h5C12.4 4 14 5.6 14 7.5V20c-.8-.6-1.9-1-3-1H5.5c-.8 0-1.5-.7-1.5-1.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5h-5C11.6 4 10 5.6 10 7.5V20c.8-.6 1.9-1 3-1h5.5c.8 0 1.5-.7 1.5-1.5z"/></svg>';
  var CHEV = '<svg class="mk-chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6-1.4-1.4L12.2 12 7.6 7.4z"/></svg>';
  var BACK = '<svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';

  var CSS = [
    ".mk-root{max-width:760px;padding-bottom:0}",
    ".mk-screen{background:#e8f0fd;min-height:100vh;display:flex;flex-direction:column}",
    ".mk-screen .mk-hdr{background:linear-gradient(#fff,#e8f0fd);padding-top:calc(20px + env(safe-area-inset-top))}",
    ".mk-head{flex:1;min-width:0}",
    ".mk-head b{display:block;font-size:28px;color:#0c1f4a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".mk-head small{display:block;font-size:14px;color:#8b93a0;margin-top:4px}",
    ".mk-screen .mk-round{background:#fff}",
    ".mk-sheet{flex:1;background:#fff;border-radius:32px 32px 0 0;padding:8px 0 120px}",
    ".mk-page{display:flex;flex-direction:column;min-height:100vh;background:#fff}",
    ".mk-grow{flex:1}",
    ".mk-qcard{background:#f3f7ff;border-radius:22px;padding:14px}",
    ".mk-qtop{display:flex;align-items:flex-start;gap:12px}",
    ".mk-badge{width:34px;height:34px;border-radius:50%;background:#1f4aa8;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;flex-shrink:0}",
    ".mk-qtext{flex:1;min-width:0;padding-top:6px;font-weight:700;color:#0c1f4a;white-space:pre-wrap;overflow-wrap:anywhere}",
    ".mk-more{border:0;background:none;font-size:22px;color:#8a94ad;cursor:pointer;padding:4px 8px}",
    ".mk-toggle{display:flex;justify-content:space-between;width:100%;margin-top:12px;border:0;border-radius:14px;background:#e6eefb;color:#1f4aa8;font:700 14px inherit;padding:10px 14px;cursor:pointer}",
    ".mk-row{display:flex;align-items:center;gap:12px;margin-top:8px;padding:10px;border-radius:14px;background:#fff;color:#0c1f4a}",
    ".mk-row i{width:30px;height:30px;border-radius:10px;background:#e6eefb;color:#1f4aa8;font-style:normal;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0}",
    ".mk-row span{flex:1;min-width:0;overflow-wrap:anywhere}",
    ".mk-row.ok{background:#e1efe2;font-weight:700}",
    ".mk-row.ok i{background:#2e7d32;color:#fff}",
    ".mk-foot{position:sticky;bottom:0;background:#fff;padding:8px 16px calc(16px + env(safe-area-inset-bottom))}",
    ".mk-note{font-size:13px;color:#0c1f4a;white-space:pre-line;margin-bottom:8px}",
    ".mk-two{display:flex;gap:12px}",
    ".mk-b{flex:1;height:50px;border-radius:25px;border:1px solid #1f4aa8;background:#1f4aa8;color:#fff;font:700 15px inherit;cursor:pointer}",
    ".mk-b.line{background:#fff;color:#1f4aa8}",
    ".mk-b.small{flex:0 0 auto;height:42px;padding:0 20px}",
    ".mk-b:disabled{opacity:.45;cursor:default}",
    ".mk-scrim{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:200;display:flex;align-items:center;justify-content:center;padding:20px}",
    ".mk-dlg{width:100%;max-width:440px;max-height:90vh;overflow:auto;background:#fff;border-radius:24px;padding:22px;color:#0c1f4a}",
    ".mk-dlg h2{font-size:20px;margin-bottom:14px}",
    ".mk-dlg textarea,.mk-dlg input[type=text]{width:100%;min-width:0;border:1px solid #cfd9ec;border-radius:14px;padding:14px;font:inherit}",
    ".mk-dlg label{display:flex;align-items:center;gap:10px;margin-top:10px}",
    ".mk-dlg .mk-two{margin-top:18px}",
    ".mk-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-top:10px}",
    ".mk-grid button{height:46px;border:0;border-radius:14px;background:#f1f6fe;color:#ea5c68;font:700 17px inherit;cursor:pointer}",
    ".mk-grid button.on{background:#ea5c68;color:#fff}",
    ".mk-ans{grid-column:1/-1;background:#f1f6fe;border-radius:20px;padding:18px}",
    ".mk-ans small{display:block;color:#8a94ad}",
    ".mk-ans b{display:block;margin-bottom:10px}"
  ].join("");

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
    var t = add(document.body, h("div", "mk-toast show", message)).lastChild;
    setTimeout(function () { t.remove(); }, 2400);
  }

  function full(on) {
    document.documentElement.classList.toggle("mk-testing", on);
  }

  function header(title, sub, onBack) {
    var head = h("div", "mk-hdr");
    if (onBack) {
      var back = btn("mk-round", "", onBack);
      back.innerHTML = BACK;
      back.setAttribute("aria-label", "Back");
      head.appendChild(back);
    }
    return add(head, add(h("div", "mk-head"), h("b", "", title), h("small", "", sub)));
  }

  function list(title, sub, rows, onClick, onBack) {
    var box = h("div", "mk-list");
    rows.forEach(function (r) {
      var card = h("div", "mk-card");
      card.onclick = function () { onClick(r); };
      add(card, html("div", "mk-tile", BOOK),
        add(h("div", "mk-txt"), h("div", "mk-name", r.title), h("div", "mk-meta", r.sub)),
        html("span", "", CHEV));
      box.appendChild(card);
    });
    root.replaceChildren(add(h("div", "mk-screen"), header(title, sub, onBack), add(h("div", "mk-sheet"), box)));
  }

  function unitRows(subject, all) {
    var key = sanitizeKey(subject);
    var counts = (docs[key] || {}).units || {};
    var live = units[key] || {};
    return Object.keys(live).filter(function (id) { return all || counts[id] > 0; }).map(function (id) {
      return { id: id, title: live[id].name || id, sub: (counts[id] || 0) + " questions" };
    });
  }

  function watchUnits(subject) {
    var key = sanitizeKey(subject);
    if (watched[key]) return;
    watched[key] = true;
    colWatch(unitsPath(key), function (s) { units[key] = s.val() || {}; render(); }, function () {});
  }

  function render() {
    if (test || ed) return;
    if (role === null) return list("Mock Tests", "Loading...", [], null);
    var prof = role === "professor";
    var subject = prof ? assigned || picked : picked;
    var back = function () { picked = ""; render(); };
    if (subject) {
      watchUnits(subject);
      var rows = unitRows(subject, prof);
      var sub = !rows.length ? (prof ? "Add units in Notes first" : "No unit tests yet")
        : (prof ? "Choose a unit to manage questions" : "Unit wise mock tests");
      list(subject, sub, rows, function (r) {
        if (prof) openEditor(subject, r);
        else openUnit(subject, r);
      }, prof && assigned ? null : back);
      return;
    }
    var subjects = names.filter(function (n) { return prof || unitRows(n).length; }).map(function (n) {
      return { title: n, sub: prof ? "Units" : unitRows(n).length + " unit tests" };
    });
    list(prof ? "Choose subject" : "Mock Tests", prof ? "Manage mock questions" : "All subjects", subjects, function (r) {
      picked = r.title;
      render();
    });
  }

  function path(subject, unitId) {
    return "Mock/" + sanitizeKey(subject) + "/" + unitId + "/questions";
  }

  function read(snap) {
    var map = (snap.val() || {}).questions || {};
    return Object.keys(map).sort(function (a, b) { return a - b; }).map(function (k) { return map[k]; }).filter(function (q) {
      return q && q.question && values(q.options).length > 1;
    });
  }

  function dialog(title) {
    var scrim = h("div", "mk-scrim");
    var card = add(h("div", "mk-dlg"), h("h2", "", title));
    document.body.appendChild(add(scrim, card));
    return { card: card, close: function () { scrim.remove(); } };
  }

  function actions(d, cancel, ok, fn) {
    add(d.card, add(h("div", "mk-two"), btn("mk-b line", cancel, d.close), btn("mk-b", ok, fn)));
  }

  function openEditor(subject, unit) {
    var mine = ed = { subject: subject, unit: unit, qs: [], removed: [], open: new Set(), loaded: false, failed: false,
      dirty: false, busy: false, saving: false, done: false, cursor: 0, empty: 0, note: "", stop: new AbortController() };
    full(true);
    drawEditor();
    load(mine);
  }

  function load(mine) {
    mine.failed = false;
    docGet(path(mine.subject, mine.unit.id)).then(function (snap) {
      if (ed !== mine) return;
      mine.qs = read(snap);
      mine.loaded = true;
      drawEditor();
    }).catch(function () {
      if (ed !== mine) return;
      mine.failed = true;
      drawEditor();
      toast("Couldn't load questions");
    });
  }

  function closeEditor() {
    var leave = function () {
      ed.stop.abort();
      ed = null;
      full(false);
      render();
    };
    if (!ed.dirty && !ed.busy) return leave();
    var d = dialog("Discard unsaved changes?");
    actions(d, "Stay", "Discard", function () { d.close(); leave(); });
  }

  function drawEditor() {
    var y = window.scrollY;
    var page = h("div", "mk-page");
    var head = header(ed.unit.title, ed.qs.length + " questions", closeEditor);
    var plus = btn("mk-b small", "+ Add", function () { questionDialog(-1); });
    plus.disabled = !ed.loaded || ed.saving;
    head.appendChild(plus);
    var box = h("div", "mk-list mk-grow");
    if (ed.failed) box.appendChild(btn("mk-b small", "Retry", function () { load(ed); drawEditor(); }));
    else if (!ed.loaded) box.appendChild(h("div", "mk-empty", "Loading..."));
    else if (!ed.qs.length) box.appendChild(h("div", "mk-empty", "No questions yet"));
    ed.qs.forEach(function (q, i) { box.appendChild(questionCard(q, i)); });

    var gen = btn("mk-b line", ed.busy ? "Generating..." : ed.done ? "Notes finished" : "Generate new", generate);
    gen.disabled = !ed.loaded || ed.busy || ed.saving || ed.done;
    var keep = btn("mk-b", ed.saving ? "Saving..." : "Save", save);
    keep.disabled = !ed.dirty || ed.busy || ed.saving;
    var foot = add(h("div", "mk-foot"), ed.note ? h("div", "mk-note", ed.note) : null, add(h("div", "mk-two"), gen, keep));

    root.replaceChildren(add(page, head, box, foot));
    window.scrollTo(0, y);
  }

  function questionCard(q, i) {
    var card = h("div", "mk-qcard");
    var more = btn("mk-more", "⋮", function () {
      var d = dialog("Question " + (i + 1));
      add(d.card, add(h("div", "mk-two"),
        btn("mk-b line", "Edit", function () { d.close(); questionDialog(i); }),
        btn("mk-b", "Delete", function () {
          d.close();
          ed.removed.push(ed.qs.splice(i, 1)[0]);
          ed.open.clear();
          ed.dirty = true;
          drawEditor();
        })),
        add(h("div", "mk-two"), btn("mk-b line", "Cancel", d.close)));
    });
    more.disabled = ed.saving;
    var shown = ed.open.has(q);
    add(card, add(h("div", "mk-qtop"), h("div", "mk-badge", i + 1), h("div", "mk-qtext", q.question), more),
      btn("mk-toggle", shown ? "Hide answer  ▴" : "Show answer  ▾", function () {
        if (shown) ed.open.delete(q);
        else ed.open.add(q);
        drawEditor();
      }));
    if (shown) values(q.options).forEach(function (text, n) {
      var ok = n === q.answerIndex;
      card.appendChild(add(h("div", ok ? "mk-row ok" : "mk-row"), h("i", "", "ABCD"[n]), h("span", "", text), ok ? h("b", "", "✓") : null));
    });
    return card;
  }

  function insert(q, index) {
    var text = q.question.trim().toLowerCase();
    var options = q.options;
    var valid = text && options.length === 4 && options.every(function (o) { return o && o.trim(); }) &&
      q.answerIndex >= 0 && q.answerIndex < 4;
    var copy = ed.qs.some(function (x, i) { return i !== index && x.question.trim().toLowerCase() === text; });
    if (!valid || copy) return false;
    if (index < 0) ed.qs.push(q);
    else ed.qs[index] = q;
    ed.dirty = true;
    return true;
  }

  function questionDialog(index) {
    var old = index < 0 ? { question: "", options: [], answerIndex: 0, photos: [] } : ed.qs[index];
    var d = dialog(index < 0 ? "Add question" : "Edit question " + (index + 1));
    var question = h("textarea");
    question.rows = 3;
    question.placeholder = "Question";
    question.value = old.question;
    add(d.card, question, h("div", "mk-meta", "Select the correct option"));
    var fields = [0, 1, 2, 3].map(function (n) {
      var radio = h("input");
      radio.type = "radio";
      radio.name = "mkAnswer";
      radio.checked = old.answerIndex === n;
      var input = h("input");
      input.type = "text";
      input.placeholder = "Option " + "ABCD"[n];
      input.value = values(old.options)[n] || "";
      d.card.appendChild(add(h("label"), radio, input));
      return { radio: radio, input: input };
    });
    actions(d, "Cancel", index < 0 ? "Add" : "Update", function () {
      var ok = insert({
        question: question.value.trim(),
        options: fields.map(function (f) { return f.input.value.trim(); }),
        answerIndex: fields.findIndex(function (f) { return f.radio.checked; }),
        photos: values(old.photos)
      }, index);
      if (!ok) return toast("Fill every field with a unique question");
      d.close();
      drawEditor();
      if (index >= 0) toast("Updated. Tap Save to keep it.");
    });
  }

  function save() {
    var mine = ed;
    var key = sanitizeKey(mine.subject);
    var map = {};
    var count = {};
    mine.qs.forEach(function (q, i) {
      var id = String(i + 1);
      map[id] = { questionId: id, question: q.question, options: values(q.options), answerIndex: q.answerIndex,
        photos: values(q.photos), subject: mine.subject };
    });
    count[mine.unit.id] = mine.qs.length;
    mine.saving = true;
    drawEditor();
    var batch = fs.batch();
    batch.set(fs.doc(path(mine.subject, mine.unit.id)), { subject: mine.subject, unitId: mine.unit.id, unitName: mine.unit.title, questions: map });
    batch.set(fs.doc("Mock/" + key), { subject: mine.subject, units: count }, { merge: true });
    batch.commit().then(function () {
      mine.dirty = false;
      toast("Saved");
    }).catch(function (e) {
      toast("Save failed: " + e.message);
    }).then(function () {
      mine.saving = false;
      if (ed === mine) drawEditor();
    });
  }

  function generate() {
    var mine = ed;
    var added = 0;
    var result = "";
    var buffer = "";
    mine.busy = true;
    mine.note = "Reading notes of this unit...";
    drawEditor();

    function handle(line) {
      if (line.indexOf("data:") !== 0 || ed !== mine) return;
      var e = JSON.parse(line.slice(5).trim());
      if (e.type === "status") mine.note = e.text;
      else if (e.type === "error") result = e.error;
      else if (e.type === "question") {
        if (insert({ question: e.question, options: e.options, answerIndex: e.answer, photos: [] }, -1)) added++;
      } else if (["done", "more", "exhausted"].indexOf(e.type) >= 0) {
        mine.cursor = e.next || 0;
        mine.empty = e.empty || 0;
        mine.done = e.type === "exhausted" || !!e.finished;
        result = e.text || "";
      }
      drawEditor();
    }

    fetch("https://durbar-ai.vercel.app/mock/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: mine.stop.signal,
      body: JSON.stringify({
        subject: mine.subject, unit_id: mine.unit.id, unit_name: mine.unit.title, count: 10,
        start: mine.cursor, empty: mine.empty,
        exclude: mine.removed.concat(mine.qs).slice(-500).map(function (q) {
          return { question: q.question, answer: values(q.options)[q.answerIndex] || "" };
        })
      })
    }).then(function (res) {
      if (!res.ok) {
        result = res.status === 429 ? "Server is busy, try again in a minute" : "Server error (" + res.status + ")";
        return;
      }
      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      return (function pump() {
        return reader.read().then(function (part) {
          buffer += part.done ? decoder.decode() + "\n" : decoder.decode(part.value, { stream: true });
          var lines = buffer.split("\n");
          buffer = lines.pop();
          lines.forEach(handle);
          if (!part.done) return pump();
        });
      })();
    }).catch(function () {
      result = "Couldn't reach Durbar AI. Check your connection.";
    }).then(function () {
      if (ed !== mine) return;
      mine.busy = false;
      mine.note = [added ? added + " new questions. Tap Save to keep them." : "", result].filter(Boolean).join("\n");
      drawEditor();
    });
  }

  function quit() {
    if (test) clearInterval(test.timer);
    test = null;
    full(false);
    render();
  }

  function testPage(body, label, action, side) {
    var bar = h("div", "mk-hdr");
    var back = btn("mk-round", "", quit);
    back.innerHTML = BACK;
    add(bar, back, h("div", "mk-title", test.title), side);
    var wrap = add(h("div", "mk-wrap mk-page"), body, btn("mk-btn" + (label === "Start Test" ? "" : " mk-next"), label, action));
    body.classList.add("mk-grow");
    wrap.style.minHeight = "calc(100vh - 80px)";
    root.replaceChildren(bar, wrap);
    window.scrollTo(0, 0);
  }

  function openUnit(subject, unit) {
    docGet(path(subject, unit.id)).then(function (snap) {
      var qs = read(snap);
      if (!qs.length) return toast("No questions in this unit");
      qs.sort(function () { return Math.random() - 0.5; });
      test = { title: unit.title, qs: qs, i: 0 };
      full(true);
      var body = h("div");
      add(body, add(h("div", "mk-pill"), html("i", "", BOOK), h("span", "", "Mock Test")),
        h("div", "mk-rules-h", "Rules"), h("div", "mk-rules-sub", subject + " · " + qs.length + " questions"));
      [
        "This test has " + qs.length + " questions, all from " + subject + ".",
        "Questions appear in a random order.",
        "You get 60 seconds for each question.",
        "When the time ends, the question is skipped and the next one opens.",
        "Choose an option and tap Next. You can't go back to a previous question.",
        "Every correct answer gives 1 point. Wrong answers don't lose points.",
        "You need at least " + Math.ceil(qs.length / 2) + " correct answers to pass.",
        "Leaving the test in the middle will lose your progress."
      ].forEach(function (text, n) {
        body.appendChild(add(h("div", "mk-rule"), h("div", "mk-num", n + 1), h("div", "mk-rt", text)));
      });
      testPage(body, "Start Test", ask);
    }).catch(function () { toast("Couldn't load questions"); });
  }

  function ask() {
    var q = test.qs[test.i];
    var selected = -1;
    var end = Date.now() + 60000;
    var body = h("div");
    var bar = h("i");
    var opts = h("div", "mk-opts");
    var photos = h("div", "mk-photos");
    values(q.photos).slice(0, 4).forEach(function (url) {
      var img = h("img");
      img.src = url;
      photos.appendChild(img);
    });
    values(q.options).forEach(function (text, n) {
      var row = add(h("div", "mk-opt"), h("div", "mk-letter", "ABCD"[n]), h("div", "mk-ot", text));
      row.onclick = function () {
        selected = n;
        Array.from(opts.children).forEach(function (c) { c.classList.toggle("sel", c === row); });
      };
      opts.appendChild(row);
    });
    add(body, h("div", "mk-progress", "Question " + (test.i + 1) + " of " + test.qs.length),
      add(h("div", "mk-bar"), bar), h("div", "mk-q", q.question), photos, opts);

    function next() {
      clearInterval(test.timer);
      q.chosen = selected;
      test.i++;
      if (test.i < test.qs.length) ask();
      else result();
    }

    testPage(body, test.i === test.qs.length - 1 ? "Finish" : "Next  →", next);
    clearInterval(test.timer);
    test.timer = setInterval(function () {
      var left = Math.max(0, end - Date.now());
      bar.style.width = left / 600 + "%";
      if (!left) next();
    }, 100);
  }

  function result() {
    var total = test.qs.length;
    var score = test.qs.filter(function (q) { return q.chosen === q.answerIndex; }).length;
    var skipped = test.qs.filter(function (q) { return q.chosen < 0; }).length;
    var wrong = total - score - skipped;
    var need = Math.ceil(total / 2);
    var passed = score >= need;
    var color = passed ? "#2e7d32" : "#ea5c68";
    var body = h("div");
    var title = h("div", "mk-rtitle", passed ? "Passed" : "Failed");
    title.style.color = color;
    add(body, html("div", "", '<svg class="mk-ricon" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><path d="' + (passed ? "M7 12l3.5 3.5L17 9" : "M8 8l8 8M16 8l-8 8") + '"/></svg>'),
      title, h("div", "mk-rscore", score + " / " + total),
      h("div", "mk-rstats", score + " correct  ·  " + wrong + " wrong  ·  " + skipped + " skipped"));

    var missed = test.qs.map(function (q, i) { return { q: q, n: i + 1 }; }).filter(function (m) {
      return m.q.chosen >= 0 && m.q.chosen !== m.q.answerIndex;
    });
    if (missed.length) {
      var grid = h("div", "mk-grid");
      var answer = h("div", "mk-ans");
      var opened = 0;
      missed.forEach(function (m) {
        var b = btn("", m.n, function () {
          opened = opened === m.n ? 0 : m.n;
          Array.from(grid.querySelectorAll("button")).forEach(function (x) { x.classList.toggle("on", Number(x.textContent) === opened); });
          if (!opened) return answer.remove();
          var options = values(m.q.options);
          var mineText = h("b", "", "ABCD"[m.q.chosen] + ". " + options[m.q.chosen]);
          var rightText = h("b", "", "ABCD"[m.q.answerIndex] + ". " + options[m.q.answerIndex]);
          mineText.style.color = "#ea5c68";
          rightText.style.color = "#2e7d32";
          answer.replaceChildren(h("small", "", "Your answer"), mineText, h("small", "", "Correct answer"), rightText);
          grid.appendChild(answer);
        });
        grid.appendChild(b);
      });
      add(body, add(h("div", "mk-sugg-h"), h("span", "", "Wrong answers (" + missed.length + ")")),
        h("div", "mk-meta", "Tap a number to see the answer"), grid);
    }

    var tips = [score === total ? "Perfect score. Take a new test to keep challenging yourself."
      : score * 100 / total >= 80 ? "Great result. A little more practice and you will be close to a perfect score."
      : passed ? "You passed, but there is room to improve. Revise the weaker topics and try again."
      : "You needed " + need + " correct answers and were " + (need - score) + " short."];
    if (skipped) tips.push(skipped + " question(s) were skipped. Practise answering faster, you get 60 seconds each.");
    if (!passed) tips.push("Revise your notes and units before trying again.");
    var card = h("div", "mk-sugg-card");
    tips.forEach(function (tip, i) {
      add(card, i ? h("div", "mk-sugg-div") : null, add(h("div", "mk-sugg"), h("div", "mk-snum", i + 1), h("div", "mk-st", tip)));
    });
    add(body, add(h("div", "mk-sugg-h"), h("span", "", "Suggestions")), card);
    testPage(body, "Finish", quit);
  }

  function start(user) {
    root = document.getElementById("mockSlot");
    root.className = "mk-root";
    document.head.appendChild(h("style", "", CSS));
    uid = (user || firebase.auth().currentUser).uid;
    render();
    docWatch("users/" + uid, function (snap) {
      var data = snap.val() || {};
      role = String(data.role || "").trim().toLowerCase();
      assigned = String(data.assignedSubject || "").trim();
      render();
    }, function () { toast("Couldn't load mock tests."); });
    colWatch("Mock", function (s) { docs = s.val() || {}; render(); }, function () {});
    window.AppUI.subjects(function (next) {
      names = next;
      names.forEach(watchUnits);
      render();
    });
  }

  window.Tabs = window.Tabs || {};
  window.Tabs.mock = { start: start, show: function () {} };
})();