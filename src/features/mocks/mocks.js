(function () {
  var page = document.body.dataset.page;
  var app = document.getElementById("app");
  var params = new URLSearchParams(location.search);
  var BASE = "/src/features/mocks/";
  var TOTAL = 20, SECONDS = 60, PASS = 10;
  var assigned = "", isProf = false, guard = false;

  function el(tag, props) {
    var node = Object.assign(document.createElement(tag), props || {});
    node.append.apply(node, [].slice.call(arguments, 2).filter(Boolean));
    return node;
  }

  function button(text, onclick, cls) {
    return el("button", { type: "button", textContent: text, onclick: onclick, className: cls || "" });
  }

  function screen(title, sub, back, nodes) {
    var text = el("div", {}, el("h1", { textContent: title }), el("small", { textContent: sub }));
    var head = el("header", {}, back && button("←", back, "back"), text);
    var body = el("section");
    body.append.apply(body, nodes || []);
    app.replaceChildren(head, body);
  }

  function card(title, sub, onclick) {
    return el("button", { type: "button", className: "card", onclick: onclick },
      el("b", { textContent: title }), el("small", { textContent: sub }));
  }

  function go(name, query) {
    location.href = BASE + name + ".html" + (query ? "?" + new URLSearchParams(query) : "");
  }

  function fail() {
    screen("Mock Tests", "Couldn't load. Check your connection.", null,
      [button("Retry", function () { location.reload(); }, "main")]);
  }

  function subjectDoc(s) { return fs.collection("Mock").doc(sanitizeKey(s)); }

  function questionsDoc(s, u) { return subjectDoc(s).collection(u).doc("questions"); }

  function read(snap) {
    var map = (snap.data() || {}).questions || {};
    return Object.keys(map).sort(function (a, b) { return a - b; })
      .map(function (k) { return map[k]; })
      .filter(function (q) {
        return q.question && (q.options || []).length === 4 && q.options.every(Boolean) &&
          q.answerIndex >= 0 && q.answerIndex < 4;
      });
  }

  function subjectList() {
    var names, saved, live;
    function draw() {
      if (!names || (!isProf && (!saved || !live))) return;
      var cards = [];
      names.forEach(function (name) {
        var sub = "Units";
        if (!isProf) {
          var key = sanitizeKey(name);
          var units = saved[key] || {};
          var n = Object.keys(units).filter(function (u) { return units[u] > 0 && live[key + "/" + u]; }).length;
          if (!n) return;
          sub = n + " unit tests";
        }
        cards.push(card(name, sub, function () { go("sets", { subject: name }); }));
      });
      screen(isProf ? "Choose subject" : "Mock Tests",
        cards.length ? (isProf ? "Manage mock questions" : "All subjects") : "No tests yet", null, cards);
    }
    watchSubjects(function (list, message) {
      if (message && !list.length) return fail();
      names = list;
      draw();
    });
    if (isProf) return;
    fs.collection("Mock").onSnapshot(function (snap) {
      saved = {};
      snap.forEach(function (d) { saved[d.id] = d.data().units || {}; });
      draw();
    }, fail);
    fs.collectionGroup("unitItems").onSnapshot(function (snap) {
      live = {};
      snap.forEach(function (d) { live[d.ref.parent.parent.id + "/" + d.id] = true; });
      draw();
    }, fail);
  }

  function unitList(subject) {
    var units, counts;
    function draw() {
      if (!units || !counts) return;
      var cards = [];
      units.forEach(function (d) {
        var n = counts[d.id] || 0;
        if (!isProf && !n) return;
        cards.push(card(d.data().name || d.id, n + " questions", function () {
          go(isProf ? "questions" : "test", { subject: subject, unit: d.id });
        }));
      });
      var sub = !cards.length ? (isProf ? "Add units in Notes first" : "No unit tests yet")
        : (isProf ? "Choose a unit to manage questions" : "Unit wise mock tests");
      var back = assigned ? null : function () { go(isProf ? "sets" : "mock"); };
      screen(subject, sub, back, cards);
    }
    fs.collection(unitsPath(sanitizeKey(subject))).onSnapshot(function (snap) {
      units = snap.docs;
      draw();
    }, fail);
    subjectDoc(subject).onSnapshot(function (snap) {
      counts = (snap.data() || {}).units || {};
      draw();
    }, fail);
  }

  function editor(subject, unit, unitName) {
    var list = [], open = {};

    function leave() {
      if (guard) {
        screen("Discard changes?", "Unsaved questions will be lost", null, [
          button("Stay", draw, "main"),
          button("Discard", function () { guard = false; go("sets", { subject: subject }); })
        ]);
      } else go("sets", { subject: subject });
    }

    function form(index) {
      var q = list[index] || { question: "", options: ["", "", "", ""], answerIndex: 0, photos: [] };
      var text = el("textarea", { value: q.question, rows: 4, placeholder: "Question" });
      var radios = [], inputs = [];
      var rows = q.options.map(function (o, i) {
        radios[i] = el("input", { type: "radio", name: "answer", checked: i === q.answerIndex });
        inputs[i] = el("input", { value: o, placeholder: "Option " + "ABCD"[i] });
        return el("label", {}, radios[i], inputs[i]);
      });
      var message = el("small");
      var apply = button(index < list.length ? "Update" : "Add", function () {
        var question = text.value.trim();
        var options = inputs.map(function (x) { return x.value.trim(); });
        var twin = list.some(function (x, i) { return i !== index && x.question.toLowerCase() === question.toLowerCase(); });
        if (!question || !options.every(Boolean) || twin) {
          message.textContent = "Fill every field with a unique question";
          return;
        }
        list[index] = {
          question: question,
          options: options,
          answerIndex: radios.findIndex(function (r) { return r.checked; }),
          photos: q.photos || []
        };
        guard = true;
        draw();
      }, "main");
      screen(index < list.length ? "Edit question " + (index + 1) : "Add question", "Select the correct option", draw,
        [text].concat(rows, message, apply));
    }

    function save() {
      var map = {};
      list.forEach(function (q, i) {
        var id = String(i + 1);
        map[id] = { questionId: id, question: q.question, options: q.options,
          answerIndex: q.answerIndex, photos: q.photos || [], subject: subject };
      });
      var batch = fs.batch();
      var units = {};
      units[unit] = list.length;
      batch.set(questionsDoc(subject, unit), { subject: subject, unitId: unit, unitName: unitName, questions: map });
      batch.set(subjectDoc(subject), { subject: subject, units: units }, { merge: true });
      screen(unitName, "Saving...");
      batch.commit().then(function () {
        guard = false;
        draw("Saved");
      }).catch(function (e) { draw("Save failed: " + e.message); });
    }

    function draw(note) {
      var nodes = [button("+ Add", function () { form(list.length); }, "main")];
      list.forEach(function (q, i) {
        var answers = open[i] && q.options.map(function (o, j) {
          return el("div", { className: "card opt" + (j === q.answerIndex ? " ok" : ""), textContent: "ABCD"[j] + ". " + o });
        });
        var box = el("div", { className: "card" }, el("b", { textContent: i + 1 + ". " + q.question }));
        box.append.apply(box, answers || []);
        box.append(el("div", { className: "row" },
          button(open[i] ? "Hide answer" : "Show answer", function () { open[i] = !open[i]; draw(); }),
          button("Edit", function () { form(i); }),
          button("Delete", function () { list.splice(i, 1); open = {}; guard = true; draw(); })));
        nodes.push(box);
      });
      var saveButton = button("Save", save, "main");
      saveButton.disabled = !guard;
      nodes.push(saveButton);
      screen(unitName, typeof note === "string" ? note : list.length + " questions", leave, nodes);
    }

    questionsDoc(subject, unit).get().then(function (snap) {
      list = read(snap);
      draw();
    }).catch(fail);
  }

  function test(subject, unit) {
    var pool = [], items = [], answers = [], at = 0, timer;

    function back() { go("sets", { subject: subject }); }

    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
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
      var nodes = lines.map(function (l, i) { return el("div", { className: "card", textContent: i + 1 + ". " + l }); });
      nodes.push(button("Start Test", function () {
        items = shuffle(pool.slice()).slice(0, TOTAL);
        answers = [];
        at = 0;
        guard = true;
        question();
      }, "main"));
      screen("Mock Test", subject + " · " + TOTAL + " questions", back, nodes);
    }

    function question() {
      var q = items[at], choice = -1, end = Date.now() + SECONDS * 1000;
      var clock = el("b", { textContent: SECONDS + "s" });
      var next = button(at === TOTAL - 1 ? "Finish" : "Next", function () { submit(choice); }, "main");
      next.disabled = true;
      var options = q.options.map(function (o, i) {
        return button("ABCD"[i] + ". " + o, function () {
          choice = i;
          next.disabled = false;
          options.forEach(function (b, j) { b.className = i === j ? "opt on" : "opt"; });
        }, "opt");
      });
      var photos = (q.photos || []).map(function (src) { return el("img", { src: src, alt: "" }); });
      screen(subject, "Question " + (at + 1) + " of " + TOTAL, null,
        [clock, el("div", { className: "card", textContent: q.question })].concat(photos, options, next));
      timer = setInterval(function () {
        var left = Math.ceil((end - Date.now()) / 1000);
        clock.textContent = Math.max(left, 0) + "s";
        if (left <= 0) submit(-1);
      }, 250);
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
      var detail = el("div", { className: "card", textContent: wrong.length ? "Tap a number to see the answer" : "No wrong answers" });
      var numbers = el("div", { className: "row" });
      wrong.forEach(function (i) {
        numbers.append(button(String(i + 1), function () {
          var q = items[i];
          detail.textContent = q.question + "\n\nYour answer: " + q.options[answers[i]] +
            "\nCorrect answer: " + q.options[q.answerIndex];
        }));
      });
      screen(score >= PASS ? "Passed" : "Failed", subject, null, [
        el("div", { className: "score", textContent: score + " / " + TOTAL }),
        el("div", { textContent: score + " correct · " + wrong.length + " wrong · " + skipped + " skipped" }),
        numbers, detail, button("Finish", back, "main")
      ]);
    }

    questionsDoc(subject, unit).get().then(function (snap) {
      pool = read(snap);
      if (pool.length < TOTAL) {
        screen("Mock Test", "This unit has " + pool.length + " questions. " + TOTAL + " are needed.", back);
      } else rules();
    }).catch(fail);
  }

  function start(user) {
    fs.collection("users").doc(user.uid).get().then(function (snap) {
      var data = snap.data() || {};
      isProf = String(data.role || "").trim().toLowerCase() === "professor";
      assigned = isProf ? String(data.assignedSubject || "").trim() : "";
      var subject = assigned || params.get("subject");
      var unit = params.get("unit");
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
    if (guard) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  screen("Mock Tests", "Loading...");
  var started = false;
  auth.onAuthStateChanged(function (user) {
    if (!user) return location.replace("/");
    if (!started) {
      started = true;
      start(user);
    }
  });
})();