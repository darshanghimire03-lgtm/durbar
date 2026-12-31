(function () {
  var DIR = "/src/features/mocks/";
  var FILES = {
    mock: [["mock.html", "common.js"], ["mocks.css", ".tile"], ["common.js", "var M"], ["mock.js", "M.start"],
      ["sets.html", "sets.js"], ["sets.js", "M.start"], ["questions.html", "questions.js"], ["questions.js", "M.start"],
      ["test.html", "test.js"], ["test.js", "M.start"]],
    rank: [["rank.html", "podium"]]
  };
  var boxes = {};

  var style = document.createElement("style");
  style.textContent = ".tab-frame{position:fixed;top:0;left:0;width:100%;height:calc(100% - 80px - env(safe-area-inset-bottom));background:#e8f0fd;z-index:20;display:none;overflow:auto}" +
    ".tab-frame iframe{display:block;width:100%;height:100%;border:0}" +
    ".tab-note{padding:24px 20px;color:#0c1f4a;white-space:pre-line;overflow-wrap:anywhere;line-height:1.6}" +
    ".tab-note button{display:block;margin-top:16px;padding:12px 24px;border:0;border-radius:24px;background:#1f4aa8;color:#fff;font:inherit}" +
    "@media(min-width:1024px){.tab-frame{left:var(--side-w);width:calc(100% - var(--side-w));height:100%}}body.framed #aiFab{display:none}";
  document.head.appendChild(style);

  function note(box, message, retry) {
    var el = document.createElement("div");
    el.className = "tab-note";
    el.textContent = message;
    if (retry) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = "Retry";
      button.onclick = retry;
      el.appendChild(button);
    }
    box.replaceChildren(el);
  }

  function check(file) {
    var name = file[0], mustHave = file[1];
    return fetch(DIR + name, { cache: "no-store" }).then(function (res) {
      if (!res.ok) return name + ": not found (" + res.status + ")";
      return res.text().then(function (body) {
        if (!body.trim()) return name + ": file is empty";
        if (!/\.html$/.test(name) && body.trim().charAt(0) === "<") return name + ": server returns a web page instead of this file";
        if (body.indexOf(mustHave) === -1) return name + ": old or wrong content";
        return "";
      });
    }).catch(function () {
      return name + ": could not be downloaded";
    });
  }

  function load(name, box) {
    note(box, "Loading...");
    Promise.all(FILES[name].map(check)).then(function (results) {
      var problems = results.filter(Boolean);
      function retry() { load(name, box); }
      if (problems.length) {
        note(box, "Fix these files in " + DIR + "\n\n" + problems.join("\n"), retry);
        return;
      }
      var frame = document.createElement("iframe");
      frame.title = name;
      frame.onload = function () {
        var doc = frame.contentDocument;
        var css = doc.createElement("style");
        css.textContent = ".bottom-nav,#navSlot{display:none!important}body{padding-left:0!important;max-width:none!important}";
        doc.head.appendChild(css);
        setTimeout(function () {
          if (frame.contentDocument.body && !frame.contentDocument.body.innerText.trim()) {
            note(box, name + ".html opened but shows nothing.\nAddress: " + frame.contentWindow.location.pathname, retry);
          }
        }, 5000);
      };
      frame.src = DIR + name + ".html?v=" + Date.now();
      box.replaceChildren(frame);
    });
  }

  function show(name) {
    Object.keys(boxes).forEach(function (k) { boxes[k].style.display = k === name ? "block" : "none"; });
    document.body.classList.toggle("framed", !!name);
  }

  function open(name) {
    if (!boxes[name]) {
      boxes[name] = document.createElement("div");
      boxes[name].className = "tab-frame";
      document.body.appendChild(boxes[name]);
      load(name, boxes[name]);
    }
    show(name);
    document.querySelectorAll(".nav-item").forEach(function (n) {
      n.classList.toggle("active", n.dataset.nav === name);
    });
  }

  document.addEventListener("click", function (e) {
    var item = e.target.closest(".nav-item");
    if (!item) return;
    if (FILES[item.dataset.nav]) {
      e.preventDefault();
      open(item.dataset.nav);
    } else if (item.dataset.view) {
      show("");
      document.querySelectorAll("[data-nav]").forEach(function (n) { n.classList.remove("active"); });
    }
  });

  var path = location.pathname.match(/^\/(mock|rank)\/?$/);
  var first = new URLSearchParams(location.search).get("open") || (path && path[1]);
  if (!FILES[first]) return;
  var wait = setInterval(function () {
    if (!document.querySelector(".nav-item[data-nav]") || typeof auth === "undefined" || !auth.currentUser) return;
    clearInterval(wait);
    history.replaceState({}, "", "/home/");
    open(first);
  }, 150);
})();