M.start(function (s) {
  var el = M.el, text = M.text, button = M.button;
  var subject = s.subject, TOTAL = 20, SECONDS = 60, PASS = 10;
  var pool = [], items = [], answers = [], at = 0, timer, running = false;
  if (!subject || !s.unit) return location.replace(M.BASE + "mock.html");

  function back() { M.go("sets", { subject: subject }); }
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
  function badge(passed) {
    var n = el("div", { className: "result" });
    n.innerHTML = '<svg class="result" viewBox="0 0 120 120" fill="none"><rect x="34" y="22" width="52" height="70" rx="8" fill="#E4EEFC" stroke="#B8D0F8" stroke-width="3"/>' +
      '<rect x="50" y="14" width="20" height="10" rx="3" fill="#B8D0F8"/><path d="M46 38H74M46 48H74M46 58H62M14 38l8 6M12 60h10M14 82l8-6M106 38l-8 6M108 60H98M106 82l-8-6" stroke="#B8D0F8" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="84" cy="76" r="14" fill="' + (passed ? "#2E9E5B" : "#EF4B58") + '"/><path d="' + (passed ? "M77 76l5 5 9-10" : "M78 70l12 12M90 70L78 82") + '" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg>';
    return n.firstChild;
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
      running = true;
      question();
    }, "main"));
    M.screen("Mock Test", subject + " · " + TOTAL + " questions", back, nodes);
  }
  function question() {
    var q = items[at], choice = -1, end = Date.now() + SECONDS * 1000;
    var next = button(at === TOTAL - 1 ? "Finish" : "Next", function () { submit(choice); }, "main");
    next.append(M.icon("arrow"));
    next.disabled = true;
    var fill = el("div");
    fill.style.width = (at + 1) / TOTAL * 100 + "%";
    var options = q.options.map(function (o, i) {
      return el("button", { type: "button", className: "opt", onclick: function () {
        choice = i;
        next.disabled = false;
        options.forEach(function (b, j) { b.className = i === j ? "opt on" : "opt"; });
      } }, text("i", "ABCD"[i]), text("span", o));
    });
    M.screen(subject, "", null, [el("div", { className: "bar" }, fill), rich(q.question), M.photos(q.photos)].concat(options, next));
    var clock = M.app.querySelector("header small");
    function tick() {
      var left = Math.ceil((end - Date.now()) / 1000);
      if (left <= 0) return submit(-1);
      clock.textContent = "Question " + (at + 1) + " of " + TOTAL + " · " + left + "s left";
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
    running = false;
    var score = 0, skipped = 0, wrong = [];
    items.forEach(function (q, i) {
      if (answers[i] === q.answerIndex) score++;
      else if (answers[i] < 0) skipped++;
      else wrong.push(i);
    });
    var detail = text("div", wrong.length ? "Tap a number to see the answer" : "No wrong answers", "box");
    detail.style.whiteSpace = "pre-wrap";
    var numbers = el("div", { className: "photos" });
    wrong.forEach(function (i) {
      numbers.append(button(i + 1, function () {
        var q = items[i];
        detail.textContent = q.question + "\n\nYour answer: " + q.options[answers[i]] + "\nCorrect answer: " + q.options[q.answerIndex];
      }));
    });
    M.screen(score >= PASS ? "Passed" : "Failed", subject, null, [
      badge(score >= PASS),
      text("div", score + " / " + TOTAL, "score"),
      text("small", score + " correct · " + wrong.length + " wrong · " + skipped + " skipped", "center"),
      numbers, detail, button("Finish", back, "main")
    ]);
  }

  window.addEventListener("beforeunload", function (e) {
    if (running) { e.preventDefault(); e.returnValue = ""; }
  });
  Promise.all([
    M.questionsDoc(subject, s.unit).get(),
    load("https://cdn.jsdelivr.net/npm/marked@15.0.6/marked.min.js"),
    load("https://cdn.jsdelivr.net/npm/dompurify@3.2.4/dist/purify.min.js")
  ]).then(function (r) {
    pool = M.read(r[0]);
    if (pool.length < TOTAL) M.screen("Mock Test", "This unit has " + pool.length + " questions. " + TOTAL + " are needed.", back);
    else rules();
  }).catch(M.fail);
});