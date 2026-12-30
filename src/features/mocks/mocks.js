(function () {
  var UI, h, add, btn, values, toast;
  var root, uid = "", role = null, picked = "", test = null;
  var names = [], docs = {}, units = {}, watched = {};
  var QUESTS = [
    { id: "practice", title: "Spend 5 minutes in mock tests", reward: 50, target: 300000 },
    { id: "pass", title: "Pass a mock test", reward: 30, target: 1 },
    { id: "perfect", title: "Score 20/20 in a mock test", reward: 100, target: 1 }
  ];

  function today() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }

  function key(q) {
    return "daily_quests." + uid + "." + today() + "." + q.id;
  }

  function progress(q) {
    try { return Math.min(Number(localStorage.getItem(key(q))) || 0, q.target); } catch (e) { return 0; }
  }

  function record(q, amount) {
    try { localStorage.setItem(key(q), Math.min(progress(q) + amount, q.target)); } catch (e) {}
  }

  function claimed(data) {
    return data.questDay === today() ? data.questClaimed || [] : [];
  }

  function rewards() {
    var stop;
    var d = UI.dialog("Daily Quests", function () { stop(); });
    var box = h("div");
    var busy = "";
    var data = null;
    add(d.card, h("div", "mk-meta", "Collect before midnight. Quests reset every day."), box,
      add(h("div", "mk-two"), btn("mk-b line", "Close", d.close)));

    function clock(ms) {
      var s = Math.floor(ms / 1000);
      return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }

    function draw() {
      box.replaceChildren();
      QUESTS.forEach(function (q) {
        var got = !!data && claimed(data).indexOf(q.id) >= 0;
        var value = got ? q.target : progress(q);
        var bar = h("progress");
        bar.max = q.target;
        bar.value = value;
        var b = btn("mk-b small", got ? "Collected" : busy === q.id ? "Collecting..." : "Collect", function () { claim(q); });
        b.disabled = !data || got || !!busy || value < q.target;
        var status = got ? "Completed" : q.id === "practice" ? clock(value) + " / " + clock(q.target) : value + " / " + q.target;
        box.appendChild(add(h("div", "mk-quest"), h("b", "", q.title), bar,
          add(h("div", "mk-two"), h("span", "mk-meta", "+" + q.reward + " pts · " + status), b)));
      });
    }

    function claim(q) {
      var ref = fs.doc("Rank/" + uid);
      busy = q.id;
      draw();
      fs.runTransaction(function (t) {
        return t.get(ref).then(function (doc) {
          var old = doc.data() || {};
          var done = claimed(old);
          if (done.indexOf(q.id) >= 0) return;
          t.set(ref, { questDay: today(), questClaimed: done.concat(q.id), questPoints: (old.questPoints || 0) + q.reward }, { merge: true });
        });
      }).then(function () {
        toast("+" + q.reward + " pts collected");
      }).catch(function () {
        toast("Couldn't collect. Try again.");
      }).then(function () {
        busy = "";
        draw();
      });
    }

    stop = docWatch("Rank/" + uid, function (s) { data = s.val() || {}; draw(); }, function () {});
    draw();
  }

  function unitRows(subject) {
    var k = sanitizeKey(subject);
    var counts = (docs[k] || {}).units || {};
    var live = units[k] || {};
    return Object.keys(live).filter(function (id) { return counts[id] > 0; }).map(function (id) {
      return { id: id, title: live[id].name || id, sub: counts[id] + " questions" };
    });
  }

  function watchUnits(subject) {
    var k = sanitizeKey(subject);
    if (watched[k]) return;
    watched[k] = true;
    colWatch(unitsPath(k), function (s) { units[k] = s.val() || {}; render(); }, function () {});
  }

  function redirect() {
    if (role === "professor" && document.getElementById("view-mock").classList.contains("active")) {
      location.replace("/src/features/mocks/sets.html");
    }
  }

  function render() {
    if (test) return;
    if (role === null) return UI.list(root, "Mock Tests", "Loading...", []);
    if (role === "professor") return UI.list(root, "Mock Tests", "Manage mock questions",
      [{ title: "Sets", sub: "Open your units" }], function () { location.href = "/src/features/mocks/sets.html"; });
    if (picked) {
      var rows = unitRows(picked);
      return UI.list(root, picked, rows.length ? "Unit wise mock tests" : "No unit tests yet", rows,
        function (r) { openUnit(picked, r); },
        function () { picked = ""; render(); });
    }
    var reward = btn("mk-round", "🎁", rewards);
    reward.setAttribute("aria-label", "Daily quests");
    UI.list(root, "Mock Tests", "All subjects", names.filter(function (n) { return unitRows(n).length; }).map(function (n) {
      return { title: n, sub: unitRows(n).length + " unit tests" };
    }), function (r) { picked = r.title; render(); }, null, reward);
  }

  function full(on) {
    document.documentElement.classList.toggle("mk-testing", on);
  }

  function quit() {
    if (test) clearInterval(test.timer);
    test = null;
    full(false);
    render();
  }

  function screen(body, label, action, timer) {
    var back = function () {
      if (test.running) toast("Back is disabled during the test");
      else quit();
    };
    var bar = UI.header(test.subject, test.title, back);
    add(bar, timer);
    body.classList.add("mk-grow");
    var wrap = add(h("div", "mk-wrap mk-page"), body, btn("mk-btn mk-next", label, action));
    wrap.style.minHeight = "calc(100vh - 90px)";
    root.replaceChildren(bar, wrap);
    window.scrollTo(0, 0);
  }

  function openUnit(subject, unit) {
    docGet(UI.path(subject, unit.id)).then(function (snap) {
      var seen = {};
      var pool = UI.read(snap).filter(function (q) {
        var k = q.question.trim().toLowerCase();
        if (seen[k]) return false;
        seen[k] = true;
        return true;
      });
      if (pool.length < 20) return toast("This unit has " + pool.length + " questions. 20 are needed.");
      pool.sort(function () { return Math.random() - 0.5; });
      test = { subject: subject, title: unit.title, qs: pool.slice(0, 20), i: 0, running: false };
      full(true);
      var body = h("div");
      add(body, add(h("div", "mk-pill"), UI.html("i", "", UI.BOOK), h("span", "", "Mock Test")),
        h("div", "mk-rules-h", "Rules"), h("div", "mk-rules-sub", subject + " · 20 questions"));
      [
        "This test has 20 questions, all from " + subject + ".",
        "Questions appear in a random order.",
        "You get 60 seconds for each question.",
        "When the time ends, the question is skipped and the next one opens.",
        "Choose an option and tap Next. You can't go back to a previous question.",
        "Every correct answer gives 1 point. Wrong answers don't lose points.",
        "You need at least 10 correct answers to pass.",
        "Leaving the test in the middle will lose your progress."
      ].forEach(function (text, n) {
        body.appendChild(add(h("div", "mk-rule"), h("div", "mk-num", n + 1), h("div", "mk-rt", text)));
      });
      screen(body, "▶  Start Test", function () {
        test.running = true;
        ask();
      });
    }).catch(function () { toast("Couldn't load questions"); });
  }

  function ask() {
    var q = test.qs[test.i];
    var selected = -1;
    var started = Date.now();
    var body = h("div");
    var bar = h("i");
    var time = h("span", "", "01:00");
    var timer = add(h("div", "mk-timer"), time);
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
    add(body, h("div", "mk-progress", "Question " + (test.i + 1) + " of 20"), add(h("div", "mk-bar"), bar),
      h("div", "mk-q", q.question), photos, opts);

    test.next = function (choice) {
      clearInterval(test.timer);
      q.chosen = choice;
      if (choice >= 0) record(QUESTS[0], Math.min(Date.now() - started, 60000));
      test.i++;
      if (test.i < 20) ask();
      else result();
    };

    screen(body, test.i === 19 ? "Finish" : "Next  →", function () { test.next(selected); }, timer);
    clearInterval(test.timer);
    test.timer = setInterval(function () {
      var left = Math.max(0, 60000 - (Date.now() - started));
      var seconds = Math.ceil(left / 1000);
      bar.style.width = left / 600 + "%";
      time.textContent = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
      timer.classList.toggle("urgent", seconds <= 10);
      if (!left) test.next(-1);
    }, 100);
  }

  function result() {
    var total = test.qs.length;
    var score = test.qs.filter(function (q) { return q.chosen === q.answerIndex; }).length;
    var skipped = test.qs.filter(function (q) { return q.chosen < 0; }).length;
    var wrong = total - score - skipped;
    var passed = score >= 10;
    test.running = false;
    if (passed) record(QUESTS[1], 1);
    if (score === total) record(QUESTS[2], 1);

    var body = h("div");
    var title = h("div", "mk-rtitle", passed ? "✓ Passed" : "✕ Failed");
    title.style.color = passed ? "#2e7d32" : "#ea5c68";
    add(body, title, h("div", "mk-rscore", score + " / " + total),
      h("div", "mk-rstats", score + " correct  ·  " + wrong + " wrong  ·  " + skipped + " skipped"));

    var missed = test.qs.map(function (q, i) { return { q: q, n: i + 1 }; }).filter(function (m) {
      return m.q.chosen >= 0 && m.q.chosen !== m.q.answerIndex;
    });
    if (missed.length) {
      var grid = h("div", "mk-grid");
      var answer = h("div", "mk-ans");
      var opened = 0;
      missed.forEach(function (m) {
        grid.appendChild(btn("", m.n, function () {
          opened = opened === m.n ? 0 : m.n;
          Array.from(grid.querySelectorAll("button")).forEach(function (x) { x.classList.toggle("on", Number(x.textContent) === opened); });
          if (!opened) return answer.remove();
          var options = values(m.q.options);
          var mine = h("b", "", "ABCD"[m.q.chosen] + ". " + options[m.q.chosen]);
          var right = h("b", "", "ABCD"[m.q.answerIndex] + ". " + options[m.q.answerIndex]);
          mine.style.color = "#ea5c68";
          right.style.color = "#2e7d32";
          answer.replaceChildren(h("small", "", "Your answer"), mine, h("small", "", "Correct answer"), right);
          grid.appendChild(answer);
        }));
      });
      add(body, add(h("div", "mk-sugg-h"), h("span", "", "Wrong answers (" + missed.length + ")")),
        h("div", "mk-meta", "Tap a number to see the answer"), grid);
    }

    var tips = [];
    if (score === total) tips.push("Perfect score. Take a new test to keep challenging yourself.");
    else if (score >= 16) tips.push("Great result. A little more practice and you will be close to a perfect score.");
    else if (passed) tips.push("You passed, but there is room to improve. Revise the weaker topics and try again.");
    else tips.push("You needed 10 correct answers and were " + (10 - score) + " short.", "Revise your " + test.subject + " notes and units before trying again.");
    if (skipped) tips.push(skipped + " question(s) were skipped. Practise answering faster, you get 60 seconds each.");
    if (wrong && !passed) tips.push("Take another test after revising to see your progress. New questions will be generated.");
    var card = h("div", "mk-sugg-card");
    tips.forEach(function (tip, i) {
      add(card, i ? h("div", "mk-sugg-div") : null, add(h("div", "mk-sugg"), h("div", "mk-snum", i + 1), h("div", "mk-st", tip)));
    });
    add(body, add(h("div", "mk-sugg-h"), h("span", "", "Suggestions")), card);
    screen(body, "Finish", quit);
  }

  function start(user) {
    UI = window.MockUI;
    h = UI.h;
    add = UI.add;
    btn = UI.btn;
    values = UI.values;
    toast = UI.toast;
    root = document.getElementById("mockSlot");
    root.className = "mk-root";
    uid = (user || firebase.auth().currentUser).uid;

    var away = -1;
    document.addEventListener("visibilitychange", function () {
      if (!test || !test.running) return;
      if (document.hidden) {
        away = test.i;
        return;
      }
      if (away < 0) return;
      if (test.i === away) test.next(-1);
      away = -1;
      toast("You left the test. Question skipped.");
    });
    window.addEventListener("beforeunload", function (e) {
      if (test && test.running) {
        e.preventDefault();
        e.returnValue = "";
      }
    });

    render();
    docWatch("users/" + uid, function (snap) {
      role = String((snap.val() || {}).role || "").trim().toLowerCase();
      render();
      redirect();
    }, function () { toast("Couldn't load mock tests."); });
    colWatch("Mock", function (s) { docs = s.val() || {}; render(); }, function () {});
    watchSubjects(function (next) {
      names = next;
      names.forEach(watchUnits);
      render();
    });
  }

  window.Tabs = window.Tabs || {};
  window.Tabs.mock = { start: start, show: function () { setTimeout(redirect, 0); } };
})();