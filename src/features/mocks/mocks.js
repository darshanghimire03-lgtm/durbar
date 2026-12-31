(function () {
  var page = document.body.dataset.page, app = document.getElementById("app");
  var params = new URLSearchParams(location.search);
  var BASE = "/src/features/mocks/", AI = "https://durbar-ai.vercel.app/mock/stream";
  var TOTAL = 20, SECONDS = 60, PASS = 10;
  var assigned = "", isProf = false, guard = false, started = false;

  function el(tag, props) {
    var n = Object.assign(document.createElement(tag), props || {});
    n.append.apply(n, [].slice.call(arguments, 2).filter(Boolean));
    return n;
  }
  function text(tag, value, cls) { return el(tag, { textContent: value, className: cls || "" }); }
  function button(label, onclick, cls) { return el("button", { type: "button", textContent: label, onclick: onclick, className: cls || "" }); }
  function screen(title, sub, back, nodes) {
    var head = el("header", {}, back && button("←", back, "back"), el("div", {}, text("h1", title), text("small", sub)));
    var body = el("section");
    body.append.apply(body, nodes || []);
    app.replaceChildren(head, body);
  }
  function tile(title, sub, onclick) {
    return el("button", { type: "button", className: "tile", onclick: onclick },
      text("i", "📖"), el("span", {}, text("b", title), text("small", sub)), text("b", "›"));
  }
  function go(name, query) { location.href = BASE + name + ".html" + (query ? "?" + new URLSearchParams(query) : ""); }
  function fail() { screen("Mock Tests", "Couldn't load mock tests.", null, [button("Retry", function () { location.reload(); }, "main")]); }
  function subjectDoc(s) { return fs.collection("Mock").doc(sanitizeKey(s)); }
  function questionsDoc(s, u) { return subjectDoc(s).collection(u).doc("questions"); }
  function valid(q) {
    return q.question && (q.options || []).length === 4 && q.options.every(Boolean) && q.answerIndex >= 0 && q.answerIndex < 4;
  }
  function read(snap) {
    var map = (snap.data() || {}).questions || {};
    return Object.keys(map).sort(function (a, b) { return a - b; }).map(function (k) { return map[k]; }).filter(valid);
  }
  function photos(list, onclick) {
    var grid = el("div", { className: "photos" });
    (list || []).forEach(function (src, i) {
      grid.append(el("img", { src: src, alt: "", onclick: function () { if (onclick) onclick(i); } }));
    });
    return grid;
  }

  function subjectList() {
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
      screen(isProf ? "Choose subject" : "Mock Tests", isProf ? "Manage mock questions" : "All subjects", null, tiles);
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

  function unitList(subject) {
    var units, counts;
    function draw() {
      if (!units || !counts) return;
      var tiles = [];
      units.forEach(function (d) {
        var n = counts[d.id] || 0;
        if (!isProf && !n) return;
        tiles.push(tile(d.data().name || d.id, n + " questions", function () {
          go(isProf ? "questions" : "test", { subject: subject, unit: d.id });
        }));
      });
      var sub = !tiles.length ? (isProf ? "Add units in Notes first" : "No unit tests yet")
        : (isProf ? "Choose a unit to manage questions" : "Unit wise mock tests");
      screen(subject, sub, assigned ? null : function () { go(isProf ? "sets" : "mock"); }, tiles);
    }
    fs.collection(unitsPath(sanitizeKey(subject))).onSnapshot(function (s) { units = s.docs; draw(); }, fail);
    subjectDoc(subject).onSnapshot(function (s) { counts = (s.data() || {}).units || {}; draw(); }, fail);
  }

  function editor(subject, unit, unitName) {
    var list = [], removed = [], cursor = 0, empty = 0, busy = false, done = false, note = "";

    function popup() {
      var d = el("dialog");
      d.append.apply(d, arguments);
      app.append(d);
      d.showModal();
      return d;
    }
    function exists(question, skip) {
      return list.some(function (q, i) { return i !== skip && q.question.toLowerCase() === question.toLowerCase(); });
    }
    function leave() {
      var back = function () { guard = false; go("sets", { subject: subject }); };
      if (!guard) return back();
      var d = popup(text("b", "Discard unsaved changes?"),
        el("div", { className: "row" }, button("Stay", function () { d.remove(); }), button("Discard", back, "main")));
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
      function paint() { holder.replaceChildren(photos(pics, function (i) { pics.splice(i, 1); paint(); })); }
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
        guard = true;
        note = "Tap Save to keep it.";
        draw();
      }, "main");
      file.onchange = function () {
        ok.disabled = true;
        info.textContent = "Uploading...";
        Promise.all([].slice.call(file.files, 0, 4 - pics.length).map(upload)).then(function (urls) {
          pics = pics.concat(urls).slice(0, 4);
          info.textContent = "Photos added";
          paint();
        }).catch(function (e) { info.textContent = e.message; }).then(function () { ok.disabled = false; });
      };
      paint();
      var d = popup.apply(null, [text("b", index < list.length ? "Edit question " + (index + 1) : "Add question"), area]
        .concat(rows, file, holder, info, el("div", { className: "row" }, button("Cancel", function () { d.remove(); }), ok)));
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
          if (valid(q) && !exists(q.question)) { list.push(q); added++; guard = true; }
        } else if (["done", "more", "exhausted"].indexOf(e.type) >= 0) {
          cursor = e.next || 0;
          empty = e.empty || 0;
          done = e.type === "exhausted" || !!e.finished;
          result = e.text || "";
        }
        draw();
      }
      fetch(AI, {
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
      batch.set(questionsDoc(subject, unit), { subject: subject, unitId: unit, unitName: unitName, questions: map });
      batch.set(subjectDoc(subject), { subject: subject, units: units }, { merge: true });
      busy = true;
      note = "Saving...";
      draw();
      batch.commit().then(function () { guard = false; note = "Saved"; })
        .catch(function (e) { note = "Save failed: " + e.message; })
        .then(function () { busy = false; draw(); });
    }

    function draw() {
      var add = button("+ Add", function () { form(list.length); }, "main");
      add.disabled = busy;
      var nodes = [add];
      if (!list.length) nodes.push(text("small", "No questions yet"));
      list.forEach(function (q, i) {
        var menu = !busy && el("details", {}, text("summary", "⋮"),
          button("Edit", function () { form(i); }),
          button("Delete", function () { removed.push(list.splice(i, 1)[0]); guard = true; draw(); }, "red"));
        var card = el("div", { className: "box" },
          el("div", { className: "top" }, text("span", i + 1, "badge"), text("b", q.question, "text"), menu),
          photos(q.photos));
        q.options.forEach(function (o, j) {
          card.append(el("div", { className: "opt" + (j === q.answerIndex ? " ok" : "") }, text("i", "ABCD"[j]), text("span", o)));
        });
        nodes.push(card);
      });
      var gen = button(done ? "Notes finished" : "Generate new", generate);
      var keep = button("Save", save, "main");
      gen.disabled = busy || done;
      keep.disabled = busy || !guard;
      nodes.push(text("small", note), el("div", { className: "row" }, gen, keep));
      screen(unitName, list.length + " questions", leave, nodes);
    }

    questionsDoc(subject, unit).get().then(function (s) { list = read(s); draw(); }).catch(fail);
  }

  function test(subject, unit) {
    var pool = [], items = [], answers = [], at = 0, timer;
    function back() { go("sets", { subject: subject }); }
    function load(src) {
      return new Promise(function (ok) { document.head.append(el("script", { src: src, onload: ok, onerror: ok })); });
    }
    function rich(value) {
      var n = text("div", value, "question");
      if (/`|\*\*|\n|\|/.test(value) && window.marked && window.DOMPurify) {
        n.style.whiteSpace = "normal";
        n.innerHTML = DOMPurify.sanitize(marked.parse(value));
      }
      return n;
    }
    function rules() {
      var lines = [
        "This test has " + TOTAL + " questions, all from " + subject + ".",
        "Questions appear in a random order.",
        "You get " + SECONDS + " seconds for each question.",
        "When the time ends, the question is skipped and the next one opens.",
        "Choose an option and tap Next. You can't go back to a previous question.",
        "Every correct answer gives 1 point. Wrong answers don't lose points.",
        "You need at least " + PASS + " correct answers to pass.",
        "Leaving the test in the middle will lose your progress."
      ];
      var nodes = [text("h1", "Rules")].concat(lines.map(function (l, i) {
        return el("div", { className: "top" }, text("span", i + 1, "badge"), text("div", l, "text"));
      }));
      nodes.push(button("Start Test", function () {
        items = pool.map(function (q) { return [Math.random(), q]; }).sort(function (a, b) { return a[0] - b[0]; })
          .slice(0, TOTAL).map(function (x) { return x[1]; });
        answers = [];
        at = 0;
        guard = true;
        question();
      }, "main"));
      screen("Mock Test", subject + " · " + TOTAL + " questions", back, nodes);
    }
    function question() {
      var q = items[at], choice = -1, end = Date.now() + SECONDS * 1000;
      var fill = el("div"), next = button(at === TOTAL - 1 ? "Finish" : "Next →", function () { submit(choice); }, "main");
      fill.style.width = ((at + 1) / TOTAL * 100) + "%";
      next.disabled = true;
      var options = q.options.map(function (o, i) {
        return el("button", { type: "button", className: "opt", onclick: function () {
          choice = i;
          next.disabled = false;
          options.forEach(function (b, j) { b.className = i === j ? "opt on" : "opt"; });
        } }, text("i", "ABCD"[i]), text("span", o));
      });
      screen(subject, "Question " + (at + 1) + " of " + TOTAL, null,
        [el("div", { className: "bar" }, fill), rich(q.question), photos(q.photos)].concat(options, next));
      var clock = app.querySelector("header small");
      function tick() {
        var left = Math.ceil((end - Date.now()) / 1000);
        if (left <= 0) return submit(-1);
        clock.textContent = "Question " + (at + 1) + " of " + TOTAL + " · ⏱ " + left + "s";
      }
      timer = setInterval(tick, 250);
      tick();
    }
    function submit(value) {
      clearInterval(timer);
      answers[at++] = value;
      if (at < TOTAL) question();
      else result();
    }
    function result() {
      guard = false;
      var score = 0, skipped = 0, wrong = [];
      items.forEach(function (q, i) {
        if (answers[i] === q.answerIndex) score++;
        else if (answers[i] < 0) skipped++;
        else wrong.push(i);
      });
      var detail = text("div", wrong.length ? "Tap a number to see the answer" : "No wrong answers", "box");
      var numbers = el("div", { className: "photos" });
      wrong.forEach(function (i) {
        numbers.append(button(i + 1, function () {
          var q = items[i];
          detail.textContent = q.question + "\n\nYour answer: " + q.options[answers[i]] + "\nCorrect answer: " + q.options[q.answerIndex];
        }));
      });
      screen(score >= PASS ? "🎉 Passed" : "Failed", subject, null, [
        text("div", score + " / " + TOTAL, "score"),
        text("small", score + " correct · " + wrong.length + " wrong · " + skipped + " skipped"),
        numbers, detail, button("Finish", back, "main")
      ]);
    }
    Promise.all([
      questionsDoc(subject, unit).get(),
      load("https://cdn.jsdelivr.net/npm/marked@15.0.6/marked.min.js"),
      load("https://cdn.jsdelivr.net/npm/dompurify@3.2.4/dist/purify.min.js")
    ]).then(function (r) {
      pool = read(r[0]);
      if (pool.length < TOTAL) screen("Mock Test", "This unit has " + pool.length + " questions. " + TOTAL + " are needed.", back);
      else rules();
    }).catch(fail);
  }

  function start(user) {
    fs.collection("users").doc(user.uid).get().then(function (s) {
      var data = s.data() || {};
      isProf = String(data.role || "").trim().toLowerCase() === "professor";
      assigned = isProf ? String(data.assignedSubject || "").trim() : "";
      var subject = assigned || params.get("subject"), unit = params.get("unit");
      if (page === "mock") return isProf ? location.replace(BASE + "sets.html") : subjectList();
      if (page === "sets") {
        if (subject) return unitList(subject);
        return isProf ? subjectList() : location.replace(BASE + "mock.html");
      }
      if (!subject || !unit || (page === "questions" && !isProf)) return location.replace(BASE + "mock.html");
      if (page === "test") return test(subject, unit);
      fs.collection(unitsPath(sanitizeKey(subject))).doc(unit).get().then(function (d) {
        editor(subject, unit, (d.data() || {}).name || unit);
      }).catch(fail);
    }).catch(fail);
  }

  window.addEventListener("beforeunload", function (e) {
    if (guard) { e.preventDefault(); e.returnValue = ""; }
  });
  screen("Mock Tests", "Loading...");
  auth.onAuthStateChanged(function (user) {
    if (!user) return location.replace("/");
    if (!started) { started = true; start(user); }
  });
})();