(function () {
  var UI, root, names = [], docs = {}, units = {}, watched = {};
  var subject = "", test = null;

  function values(o) {
    return Array.isArray(o) ? o : Object.values(o || {});
  }

  function tests(name) {
    var counts = (docs[name] || {}).units || {};
    var live = units[name] || {};
    return Object.keys(live).filter(function (id) { return counts[id] > 0; }).map(function (id) {
      return { id: id, title: live[id].name || id, sub: counts[id] + " questions" };
    });
  }

  function render() {
    if (test) return;
    if (subject) {
      var rows = tests(subject);
      UI.screen(root, subject, rows.length ? "Unit wise mock tests" : "No unit tests yet", rows, open, function () {
        subject = "";
        render();
      });
      return;
    }
    var list = names.filter(function (n) { return tests(n).length; }).map(function (n) {
      return { title: n, sub: tests(n).length + " unit tests" };
    });
    UI.screen(root, "Mock Tests", "All subjects", list, function (r) {
      subject = r.title;
      render();
    });
  }

  function page(title, onBack) {
    UI.screen(root, title, "", [], null, onBack);
    return root.querySelector(".au-sheet");
  }

  function button(parent, label, onClick) {
    var b = UI.node("button", "au-card", label);
    b.onclick = onClick;
    parent.appendChild(b);
    return b;
  }

  function quit() {
    if (test) clearInterval(test.timer);
    test = null;
    render();
  }

  function open(unit) {
    docGet("Mock/" + sanitizeKey(subject) + "/" + unit.id + "/questions").then(function (snap) {
      var qs = values((snap.val() || {}).questions).filter(function (q) {
        return q && q.question && values(q.options).length > 1;
      });
      if (!qs.length) return;
      qs.sort(function () { return Math.random() - 0.5; });
      test = { qs: qs, i: 0, score: 0, skipped: 0 };
      var box = page(unit.title, quit);
      box.appendChild(UI.node("p", "", qs.length + " questions. You get 60 seconds for each. You need at least " +
        Math.ceil(qs.length / 2) + " correct answers to pass."));
      button(box, "Start Test", ask);
    });
  }

  function ask() {
    var q = test.qs[test.i];
    var left = 60;
    var box = page("Question " + (test.i + 1) + " / " + test.qs.length);
    var clock = UI.node("p", "", "⏱ 60s");
    box.append(clock, UI.node("b", "", q.question));
    values(q.photos).forEach(function (url) {
      var img = UI.node("img");
      img.src = url;
      img.style.maxWidth = "100%";
      box.appendChild(img);
    });
    values(q.options).forEach(function (text, n) {
      button(box, text, function () { next(n); });
    });
    button(box, "Skip", function () { next(-1); });
    clearInterval(test.timer);
    test.timer = setInterval(function () {
      clock.textContent = "⏱ " + (--left) + "s";
      if (left <= 0) next(-1);
    }, 1000);
  }

  function next(choice) {
    clearInterval(test.timer);
    if (choice < 0) test.skipped++;
    else if (choice === test.qs[test.i].answerIndex) test.score++;
    test.qs[test.i].chosen = choice;
    test.i++;
    if (test.i < test.qs.length) return ask();
    var total = test.qs.length;
    var box = page(test.score >= Math.ceil(total / 2) ? "Passed" : "Failed");
    box.appendChild(UI.node("h2", "", test.score + " / " + total));
    box.appendChild(UI.node("p", "", test.score + " correct · " + (total - test.score - test.skipped) + " wrong · " + test.skipped + " skipped"));
    test.qs.forEach(function (q) {
      if (q.chosen !== q.answerIndex) {
        box.appendChild(UI.node("p", "", q.question + " → " + values(q.options)[q.answerIndex]));
      }
    });
    button(box, "Finish", quit);
  }

  function start() {
    UI = window.AppUI;
    root = document.getElementById("mockSlot");
    render();
    UI.subjects(function (next) {
      names = next;
      names.forEach(function (n) {
        if (watched[n]) return;
        watched[n] = true;
        docWatch("Mock/" + sanitizeKey(n), function (s) { docs[n] = s.val() || {}; render(); }, function () {});
        colWatch(unitsPath(sanitizeKey(n)), function (s) { units[n] = s.val() || {}; render(); }, function () {});
      });
      render();
    });
  }

  window.Tabs = window.Tabs || {};
  window.Tabs.mock = { start: start, show: function () {} };
})();