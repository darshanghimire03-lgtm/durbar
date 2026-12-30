(function () {
  var UI = window.MockUI;
  var h = UI.h, add = UI.add, btn = UI.btn, values = UI.values, toast = UI.toast;
  var root = document.getElementById("app");
  var params = new URLSearchParams(location.search);
  var unitId = params.get("unit");
  var unitName = params.get("name") || unitId;
  var ed = { qs: [], removed: [], open: new Set(), loaded: false, failed: false, dirty: false,
    busy: false, saving: false, done: false, cursor: 0, empty: 0, note: "" };
  var subject = "";

  window.addEventListener("beforeunload", function (e) {
    if (ed.dirty || ed.busy) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  function close() {
    var leave = function () {
      ed.dirty = false;
      ed.busy = false;
      location.href = "/src/features/mocks/sets.html?subject=" + encodeURIComponent(subject);
    };
    if (!ed.dirty && !ed.busy) return leave();
    var d = UI.dialog("Discard unsaved changes?");
    add(d.card, add(h("div", "mk-two"), btn("mk-b line", "Stay", d.close), btn("mk-b", "Discard", leave)));
  }

  function load() {
    ed.failed = false;
    draw();
    docGet(UI.path(subject, unitId)).then(function (snap) {
      ed.qs = UI.read(snap);
      ed.loaded = true;
      draw();
    }).catch(function () {
      ed.failed = true;
      draw();
      toast("Couldn't load questions");
    });
  }

  function draw() {
    var y = window.scrollY;
    var head = UI.header(unitName, ed.qs.length + " questions", close);
    var plus = btn("mk-b small", "+ Add", function () { form(-1); });
    plus.disabled = !ed.loaded || ed.saving;
    head.appendChild(plus);

    var box = h("div", "mk-list mk-grow");
    if (ed.failed) box.appendChild(btn("mk-b small", "Retry", load));
    else if (!ed.loaded) box.appendChild(h("div", "mk-empty", "Loading..."));
    else if (!ed.qs.length) box.appendChild(h("div", "mk-empty", "No questions yet"));
    ed.qs.forEach(function (q, i) { box.appendChild(card(q, i)); });

    var gen = btn("mk-b line", ed.busy ? "Generating..." : ed.done ? "Notes finished" : "Generate new", generate);
    gen.disabled = !ed.loaded || ed.busy || ed.saving || ed.done;
    var keep = btn("mk-b", ed.saving ? "Saving..." : "Save", save);
    keep.disabled = !ed.dirty || ed.busy || ed.saving;
    var foot = add(h("div", "mk-foot"), ed.note ? h("div", "mk-note", ed.note) : null, add(h("div", "mk-two"), gen, keep));

    root.replaceChildren(add(h("div", "mk-page"), head, box, foot));
    window.scrollTo(0, y);
  }

  function card(q, i) {
    var el = h("div", "mk-qcard");
    var more = btn("mk-more", "⋮", function () {
      var d = UI.dialog("Question " + (i + 1));
      add(d.card,
        add(h("div", "mk-two"),
          btn("mk-b line", "Edit", function () { d.close(); form(i); }),
          btn("mk-b", "Delete", function () {
            d.close();
            ed.removed.push(ed.qs.splice(i, 1)[0]);
            ed.dirty = true;
            draw();
          })),
        add(h("div", "mk-two"), btn("mk-b line", "Cancel", d.close)));
    });
    more.disabled = ed.saving;
    var shown = ed.open.has(q);
    add(el, add(h("div", "mk-qtop"), h("div", "mk-badge", i + 1), h("div", "mk-qtext", q.question), more),
      btn("mk-toggle", shown ? "Hide answer ▴" : "Show answer ▾", function () {
        if (shown) ed.open.delete(q);
        else ed.open.add(q);
        draw();
      }));
    if (shown) values(q.options).forEach(function (text, n) {
      var ok = n === q.answerIndex;
      el.appendChild(add(h("div", ok ? "mk-row ok" : "mk-row"), h("i", "", "ABCD"[n]), h("span", "", text), ok ? h("b", "", "✓") : null));
    });
    return el;
  }

  function insert(q, index) {
    var text = String(q.question || "").trim().toLowerCase();
    var valid = text && q.options.length === 4 && q.options.every(function (o) { return String(o || "").trim(); }) &&
      q.answerIndex >= 0 && q.answerIndex < 4;
    var copy = ed.qs.some(function (x, i) { return i !== index && x.question.trim().toLowerCase() === text; });
    if (!valid || copy) return false;
    if (index < 0) ed.qs.push(q);
    else ed.qs[index] = q;
    ed.dirty = true;
    return true;
  }

  function form(index) {
    var old = index < 0 ? { question: "", options: [], answerIndex: 0, photos: [] } : ed.qs[index];
    var d = UI.dialog(index < 0 ? "Add question" : "Edit question " + (index + 1));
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
    add(d.card, add(h("div", "mk-two"), btn("mk-b line", "Cancel", d.close), btn("mk-b", index < 0 ? "Add" : "Update", function () {
      var ok = insert({
        question: question.value.trim(),
        options: fields.map(function (f) { return f.input.value.trim(); }),
        answerIndex: fields.findIndex(function (f) { return f.radio.checked; }),
        photos: values(old.photos)
      }, index);
      if (!ok) return toast("Fill every field with a unique question");
      d.close();
      draw();
      if (index >= 0) toast("Updated. Tap Save to keep it.");
    })));
  }

  function save() {
    var map = {};
    var count = {};
    ed.qs.forEach(function (q, i) {
      var id = String(i + 1);
      map[id] = { questionId: id, question: q.question, options: values(q.options), answerIndex: q.answerIndex,
        photos: values(q.photos), subject: subject };
    });
    count[unitId] = ed.qs.length;
    ed.saving = true;
    draw();
    var batch = fs.batch();
    batch.set(fs.doc(UI.path(subject, unitId)), { subject: subject, unitId: unitId, unitName: unitName, questions: map });
    batch.set(fs.doc("Mock/" + sanitizeKey(subject)), { subject: subject, units: count }, { merge: true });
    batch.commit().then(function () {
      ed.dirty = false;
      toast("Saved");
    }).catch(function (e) {
      toast("Save failed: " + e.message);
    }).then(function () {
      ed.saving = false;
      draw();
    });
  }

  function generate() {
    var added = 0;
    var result = "";
    var buffer = "";
    ed.busy = true;
    ed.note = "Reading notes of this unit...";
    draw();

    function handle(line) {
      if (line.indexOf("data:") !== 0) return;
      var e = JSON.parse(line.slice(5).trim());
      if (e.type === "status") ed.note = e.text;
      else if (e.type === "error") result = e.error;
      else if (e.type === "question") {
        if (insert({ question: e.question, options: e.options, answerIndex: e.answer, photos: [] }, -1)) added++;
      } else if (["done", "more", "exhausted"].indexOf(e.type) >= 0) {
        ed.cursor = e.next || 0;
        ed.empty = e.empty || 0;
        ed.done = e.type === "exhausted" || !!e.finished;
        result = e.text || "";
      }
      draw();
    }

    fetch("https://durbar-ai.vercel.app/mock/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: subject, unit_id: unitId, unit_name: unitName, count: 10, start: ed.cursor, empty: ed.empty,
        exclude: ed.removed.concat(ed.qs).slice(-500).map(function (q) {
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
      ed.busy = false;
      ed.note = [added ? added + " new questions. Tap Save to keep them." : "", result].filter(Boolean).join("\n");
      draw();
    });
  }

  UI.professor(function (assigned) {
    subject = assigned || params.get("subject");
    if (!subject || !unitId || (assigned && params.get("subject") !== assigned)) return location.replace("/src/features/mocks/sets.html");
    load();
  });
})();