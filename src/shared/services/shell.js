(function () {
  var DIR = "/src/features/mocks/";
  var URLS = { mock: DIR + "mock.html", rank: DIR + "rank.html" };
  var boxes = {};
  var current = "";

  var style = document.createElement("style");
  style.textContent = ".tab-frame{position:fixed;top:0;left:0;width:100%;height:calc(100% - 80px - env(safe-area-inset-bottom));background:#e8f0fd;z-index:20;display:none}" +
    ".tab-frame iframe{display:block;width:100%;height:100%;border:0}" +
    "html.framed,html.framed body{overflow:hidden!important;background:#fff!important}" +
    "html.framed body>*:not(.tab-frame):not(.bottom-nav):not(style):not(script){display:none!important}" +
    "@media(max-width:1023px){.tab-frame.full{height:100%}html.bare .bottom-nav{display:none!important}}" +
    "@media(min-width:1024px){.tab-frame,.tab-frame.full{left:var(--side-w);width:calc(100% - var(--side-w));height:100%}}";
  document.head.appendChild(style);

  function sync() {
    var box = boxes[current];
    document.documentElement.classList.toggle("framed", !!box);
    document.documentElement.classList.toggle("bare", !!box && box.classList.contains("full"));
  }

  function show(name) {
    current = name;
    Object.keys(boxes).forEach(function (k) { boxes[k].style.display = k === name ? "block" : "none"; });
    sync();
  }

  function create(name, page) {
    var box = document.createElement("div");
    var frame = document.createElement("iframe");
    box.className = "tab-frame";
    frame.title = name;
    frame.onload = function () {
      var doc = frame.contentDocument;
      var css = doc.createElement("style");
      css.textContent = ".bottom-nav,#navSlot{display:none!important}body{padding:0!important;max-width:none!important;margin:0!important}";
      doc.head.appendChild(css);
      box.classList.toggle("full", /\/(questions|test)\.html$/.test(frame.contentWindow.location.pathname));
      sync();
    };
    var src = page || URLS[name];
    frame.src = src + (src.indexOf("?") < 0 ? "?" : "&") + "v=" + Date.now();
    box.appendChild(frame);
    document.body.appendChild(box);
    boxes[name] = box;
  }

  function open(name, page) {
    if (!boxes[name]) create(name, page);
    show(name);
    document.querySelectorAll(".nav-item").forEach(function (n) {
      n.classList.toggle("active", n.dataset.nav === name);
    });
  }

  document.addEventListener("click", function (e) {
    var item = e.target.closest(".nav-item");
    if (!item) return;
    if (URLS[item.dataset.nav]) {
      e.preventDefault();
      open(item.dataset.nav);
    } else if (item.dataset.view) {
      show("");
      document.querySelectorAll("[data-nav]").forEach(function (n) { n.classList.remove("active"); });
    }
  });

  var path = location.pathname.match(/^\/(mock|rank)\/?$/);
  var query = new URLSearchParams(location.search);
  var first = query.get("open") || (path && path[1]);
  var page = query.get("page") || "";
  if (!/^\/src\/features\/mocks\/[\w-]+\.html(\?.*)?$/.test(page)) page = "";
  if (!URLS[first]) return;
  var wait = setInterval(function () {
    if (!document.querySelector(".nav-item[data-nav]") || typeof auth === "undefined" || !auth.currentUser) return;
    clearInterval(wait);
    history.replaceState({}, "", "/home/");
    open(first, page);
  }, 150);
})();