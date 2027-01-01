M.start(function (s) {
  var el = M.el, text = M.text, button = M.button;
  var subject = s.subject, unit = s.unit, unitName = unit;
  var list = [], removed = [], cursor = 0, empty = 0, busy = false, done = false, dirty = false, note = "";
  var opened = new WeakSet();
  if (!s.isProf || !subject || !unit) return location.replace(M.BASE + "mock.html");

  function popup(nodes) {
    var d = el("dialog");
    d.append.apply(d, nodes);
    M.app.append(d);
    d.showModal();
    return d;
  }
  function exists(question, skip) {
    return list.some(function (q, i) { return i !== skip && q.question.toLowerCase() === question.toLowerCase(); });
  }
  function leave() {
    function back() { dirty = false; M.go("sets", { subject: subject }); }
    if (!dirty && !busy) return back();
    var d = popup([text("b", "Discard unsaved changes?"),
      el("div", { className: "row" }, button("Stay", function () { d.remove(); }), button("Discard", back, "main"))]);
  }
  function upload(source) {
    return createImageBitmap(source).then(function (img) {
      var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      var canvas = el("canvas", { width: img.width * scale, height: img.height * scale });
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      return auth.currentUser.getIdToken().then(function (token) {
        return fetch("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ image: canvas.toDataURL("image/jpeg", 0.85).split(",")[1] })
        });
      });
    }).then(function (r) { return r.json(); }).then(function (data) {
      if (!data.url) throw new Error(data.error || "Upload failed");
      return data.url;
    });
  }
  function form(index) {
    var q = list[index] || { question: "", options: ["", "", "", ""], answerIndex: 0 };
    var pics = (q.photos || []).slice(), radios = [], inputs = [];
    var area = el("textarea", { value: q.question, rows: 4, placeholder: "Question" });
    var rows = q.options.map(function (o, i) {
      radios[i] = el("input", { type: "radio", name: "answer", checked: i === q.answerIndex });
      inputs[i] = el("input", { value: o, placeholder: "Option " + "ABCD"[i] });
      return el("label", {}, radios[i], inputs[i]);
    });
    var info = text("small", "Select the correct option. Tap a photo to remove it.");
    var holder = el("div");
    function paint() { holder.replaceChildren(M.photos(pics, function (i) { pics.splice(i, 1); paint(); })); }
    var file = el("input", { type: "file", accept: "image/*", multiple: true });
    var ok = button(index < list.length ? "Update" : "Add", function () {
      var question = area.value.trim();
      var options = inputs.map(function (x) { return x.value.trim(); });
      if (!question || !options.every(Boolean) || exists(question, index)) {
        info.textContent = "Fill every field with a unique question";
        return;
      }
      list[index] = { question: question, options: options, photos: pics,
        answerIndex: radios.findIndex(function (r) { return r.checked; }) };
      dirty = true;
      note = "Tap Save to keep it.";
      draw();
    }, "main");
    file.onchange = function () {
      ok.disabled = true;
      info.textContent = "Uploading...";
      Promise.all([].slice.call(file.files, 0, 4 - pics.length).map(upload)).then(function (urls) {
        pics = pics.concat(urls);
        info.textContent = "Photos added";
        paint();
      }).catch(function (e) { info.textContent = e.message; }).then(function () { ok.disabled = false; });
    };
    paint();
    var d = popup([text("b", index < list.length ? "Edit question " + (index + 1) : "Add question"), area]
      .concat(rows, file, holder, info, el("div", { className: "row" }, button("Cancel", function () { d.remove(); }), ok)));
  }
  function generate() {
    var added = 0, result = "", buffer = "", decoder = new TextDecoder();
    busy = true;
    note = "Reading notes of this unit...";
    draw();
    function handle(line) {
      if (line.indexOf("data:") !== 0) return;
      var e = JSON.parse(line.slice(5));
      if (e.type === "status") note = e.text;
      else if (e.type === "error") result = e.error;
      else if (e.type === "question") {
        var q = { question: e.question, options: e.options, answerIndex: e.answer, photos: [] };
        if (M.valid(q) && !exists(q.question)) { list.push(q); added++; dirty = true; }
      } else if (["done", "more", "exhausted"].indexOf(e.type) >= 0) {
        cursor = e.next || 0;
        empty = e.empty || 0;
        done = e.type === "exhausted" || !!e.finished;
        result = e.text || "";
      }
      draw();
    }
    fetch("https://durbar-ai.vercel.app/mock/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: subject, unit_id: unit, unit_name: unitName, count: 10, start: cursor, empty: empty,
        exclude: removed.concat(list).slice(-500).map(function (q) { return { question: q.question, answer: q.options[q.answerIndex] }; }) })
    }).then(function (res) {
      if (!res.ok) throw new Error(res.status === 429 ? "Server is busy, try again in a minute" : "Server error (" + res.status + ")");
      var reader = res.body.getReader();
      return reader.read().then(function pump(chunk) {
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        var lines = buffer.split("\n");
        buffer = chunk.done ? "" : lines.pop();
        lines.forEach(handle);
        if (!chunk.done) return reader.read().then(pump);
      });
    }).catch(function (e) {
      result = e instanceof TypeError ? "Couldn't reach Durbar AI. Check your connection." : e.message;
    }).then(function () {
      busy = false;
      note = [added ? added + " new questions. Tap Save to keep them." : "", result].filter(Boolean).join("\n");
      draw();
    });
  }
  function save() {
    var map = {}, units = {}, batch = fs.batch();
    list.forEach(function (q, i) {
      var id = String(i + 1);
      map[id] = { questionId: id, question: q.question, options: q.options, answerIndex: q.answerIndex, photos: q.photos || [], subject: subject };
    });
    units[unit] = list.length;
    batch.set(M.questionsDoc(subject, unit), { subject: subject, unitId: unit, unitName: unitName, questions: map });
    batch.set(M.subjectDoc(subject), { subject: subject, units: units }, { merge: true });
    busy = true;
    note = "Saving...";
    draw();
    batch.commit().then(function () { dirty = false; note = "Saved"; })
      .catch(function (e) { note = "Save failed: " + e.message; })
      .then(function () { busy = false; draw(); });
  }
  function answer(q) {
    var label = text("span", opened.has(q) ? "Hide answer" : "Show answer");
    var box = el("details", { className: "answer", open: opened.has(q) }, el("summary", {}, label, M.icon("next")));
    q.options.forEach(function (o, j) {
      box.append(el("div", { className: "opt" + (j === q.answerIndex ? " ok" : "") }, text("i", "ABCD"[j]), text("span", o)));
    });
    box.ontoggle = function () {
      if (box.open) opened.add(q);
      else opened.delete(q);
      label.textContent = box.open ? "Hide answer" : "Show answer";
    };
    return box;
  }
  function draw() {
    var nodes = [];
    if (!list.length) nodes.push(text("small", "No questions yet", "center"));
    list.forEach(function (q, i) {
      var menu = !busy && el("details", { className: "menu" }, el("summary", {}, M.icon("more")),
        el("div", {},
          button("Edit", function () { form(i); }),
          button("Delete", function () { removed.push(list.splice(i, 1)[0]); dirty = true; draw(); }, "red")));
      nodes.push(el("div", { className: "box" },
        el("div", { className: "top" }, text("span", i + 1, "badge"), text("b", q.question, "text"), menu),
        q.photos && q.photos.length ? M.photos(q.photos) : null,
        answer(q)));
    });
    var add = button("+ Add", function () { form(list.length); }, "main add");
    var gen = button(done ? "Notes finished" : "Generate new", generate, "gen");
    var keep = button("Save", save, "main");
    add.disabled = busy;
    gen.disabled = busy || done;
    keep.disabled = busy || !dirty;
    M.screen(unitName, list.length + " questions", leave, nodes);
    M.app.querySelector("header").append(add);
    M.app.append(el("div", { className: "bottom" }, text("small", note, "center"), el("div", { className: "row" }, gen, keep)));
  }

  window.addEventListener("beforeunload", function (e) {
    if (dirty) { e.preventDefault(); e.returnValue = ""; }
  });
  Promise.all([fs.collection(unitsPath(sanitizeKey(subject))).doc(unit).get(), M.questionsDoc(subject, unit).get()]).then(function (r) {
    unitName = (r[0].data() || {}).name || unit;
    list = M.read(r[1]);
    draw();
  }).catch(M.fail);
});