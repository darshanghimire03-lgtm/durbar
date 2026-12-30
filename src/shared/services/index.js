(function () {
  var HEADER_URL = "/src/shared/components/header.html";
  var NAV_URL = "/src/shared/components/navigation.html";
  var PAGES = { home: "/src/features/feed/home.html", subject: "/src/features/study/subject.html", rank: "/src/features/mocks/rank.html", mock: "/src/features/mocks/mock.html", calender: "/src/features/calendar/calendar.html" };
  var TAB_SCRIPTS = ["/src/features/feed/post.js", "/src/features/study/subject.js", "/src/features/mocks/mocks.js", "/src/features/calendar/calendar.js", "/src/features/mocks/rank.js"];
  var TAB_PATHS = { home: "/home/", subject: "/subject/", rank: "/rank/", mock: "/mock/", calender: "/calendar/" };
  var PATH_TABS = { home: "home", subject: "subject", rank: "rank", mock: "mock", calendar: "calender" };

  function tabFromPath() {
    var m = location.pathname.match(/^\/(home|subject|rank|mock|calendar)\/?$/);
    return m ? PATH_TABS[m[1]] : "";
  }

  function tabFromLegacyUrl() {
    if (location.hash === "#subject") return "subject";
    if (location.hash === "#rank") return "rank";
    if (location.hash === "#mock") return "mock";
    if (location.hash === "#calender") return "calender";
    return "";
  }

  function setTabUrl(target, replace) {
    var path = TAB_PATHS[target];
    if (!path || location.pathname === path) return;
    if (replace) {
      history.replaceState({ tab: target }, "", path + location.search);
    } else {
      history.pushState({ tab: target }, "", path);
    }
  }

  function fetchText(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error(url);
      return res.text();
    });
  }

  function mount(slotId, html) {
    var slot = document.getElementById(slotId);
    if (!slot) return;
    var holder = document.createElement("template");
    holder.innerHTML = html.trim();
    slot.replaceWith(holder.content);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var tag = document.createElement("script");
      tag.src = src;
      tag.onload = resolve;
      tag.onerror = function () {
        reject(new Error(src));
      };
      document.body.appendChild(tag);
    });
  }

  function showBootError(err) {
    var feed = document.getElementById("feed") || document.getElementById("view-home");
    if (!feed) return;
    var detail = err && err.message ? err.message : "";
    if (typeof auth === "undefined" || typeof fs === "undefined") {
      detail = "Firebase is not configured. Check the Vercel environment variables.";
    }
    console.error("Boot failed", err);
    feed.textContent = "";
    var box = document.createElement("div");
    box.className = "state";
    var message = document.createElement("div");
    message.textContent = "Couldn't load the page. Check your connection.";
    box.appendChild(message);
    if (detail) {
      var info = document.createElement("div");
      info.textContent = detail;
      info.style.fontSize = "0.8rem";
      info.style.marginTop = "8px";
      box.appendChild(info);
    }
    var retry = document.createElement("button");
    retry.className = "retry-btn";
    retry.type = "button";
    retry.textContent = "Retry";
    retry.addEventListener("click", function () {
      location.reload();
    });
    box.appendChild(retry);
    feed.appendChild(box);
  }

  function loadTabScripts() {
    return Promise.all(TAB_SCRIPTS.map(function (src) {
      return loadScript(src).then(function () {
        return null;
      }, function (err) {
        return err;
      });
    })).then(function (results) {
      var failed = results.filter(Boolean);
      if (failed.length === TAB_SCRIPTS.length) throw failed[0];
      if (!window.Tabs || !window.Tabs.home) throw new Error("Missing " + TAB_SCRIPTS[0]);
    });
  }

  var keys = Object.keys(PAGES);

  Promise.all(keys.map(function (key) {
    return fetchText(PAGES[key]);
  }).concat(fetchText(HEADER_URL), fetchText(NAV_URL))).then(function (parts) {
    keys.forEach(function (key, i) {
      document.getElementById("view-" + key).innerHTML = parts[i];
    });
    mount("headerSlot", parts[keys.length]);
    mount("navSlot", parts[keys.length + 1]);
    return loadTabScripts();
  }).then(initApp).catch(showBootError);

  function initApp() {
    var tabs = window.Tabs;
    var views = {
      home: document.getElementById("view-home"),
      subject: document.getElementById("view-subject"),
      rank: document.getElementById("view-rank"),
      mock: document.getElementById("view-mock"),
      calender: document.getElementById("view-calender")
    };
    var tabButtons = document.querySelectorAll(".nav-item[data-view]");
    var started = false;

    function select(target) {
      tabButtons.forEach(function (n) {
        n.classList.toggle("active", n.getAttribute("data-view") === target);
      });
      Object.keys(views).forEach(function (key) {
        views[key].classList.toggle("active", key === target);
      });
      if (tabs[target] && tabs[target].show) tabs[target].show();
      window.scrollTo(0, 0);
    }

    tabButtons.forEach(function (item) {
      item.addEventListener("click", function () {
        var target = item.getAttribute("data-view");
        select(target);
        setTabUrl(target, false);
      });
    });

    window.addEventListener("popstate", function () {
      if (!started) return;
      select(tabFromPath() || "home");
    });

    var sheetApi = window.AuthSheet || {
      nextUrl: "",
      isBusy: function () { return false; },
      onComplete: function () {}
    };
    var nextUrl = sheetApi.nextUrl;

    function safeStart(tab, user) {
      try {
        if (tabs[tab] && tabs[tab].start) tabs[tab].start(user);
      } catch (err) {
        console.error(tab + " failed to start", err);
      }
    }

    function startApp(user) {
      if (started) return;
      started = true;
      safeStart("home", user);
      safeStart("subject", user);
      safeStart("mock", user);
      safeStart("calender", user);
      var initial = tabFromPath() || tabFromLegacyUrl() || "home";
      if (initial !== "home") select(initial);
      setTabUrl(initial, true);
    }

    sheetApi.onComplete(startApp);

    auth.onAuthStateChanged(function (user) {
      if (!user) {
        if (started) location.reload();
        return;
      }
      if (sheetApi.isBusy()) return;
      if (nextUrl) {
        location.replace(nextUrl);
        return;
      }
      startApp(user);
    });
  }
})();