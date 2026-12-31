(function () {
  var URLS = { mock: "/src/features/mocks/mock.html", rank: "/src/features/mocks/rank.html" };
  var frames = {};
  var style = document.createElement("style");
  style.textContent = ".tab-frame{position:fixed;top:0;left:0;width:100%;height:calc(100% - 80px - env(safe-area-inset-bottom));border:0;background:#e8f0fd;z-index:20;display:none}" +
    "@media(min-width:1024px){.tab-frame{left:var(--side-w);width:calc(100% - var(--side-w));height:100%}}body.framed #aiFab{display:none}";
  document.head.appendChild(style);

  function show(name) {
    Object.keys(frames).forEach(function (k) { frames[k].style.display = k === name ? "block" : "none"; });
    document.body.classList.toggle("framed", !!name);
  }

  function open(name) {
    if (!frames[name]) {
      var f = document.createElement("iframe");
      f.className = "tab-frame";
      f.title = name;
      f.onload = function () {
        var css = f.contentDocument.createElement("style");
        css.textContent = ".bottom-nav,#navSlot{display:none!important}body{padding-left:0!important;max-width:none!important}";
        f.contentDocument.head.appendChild(css);
      };
      f.src = URLS[name];
      document.body.appendChild(f);
      frames[name] = f;
    }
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
  var first = new URLSearchParams(location.search).get("open") || (path && path[1]);
  if (!URLS[first]) return;
  var wait = setInterval(function () {
    if (!document.querySelector(".nav-item[data-nav]") || typeof auth === "undefined" || !auth.currentUser) return;
    clearInterval(wait);
    history.replaceState({}, "", "/home/");
    open(first);
  }, 150);
})();