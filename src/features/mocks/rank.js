(function () {
  var view = document.getElementById("view-rank");
  var users = null, records = null, me = null, failed = false;

  function esc(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
  }

  function avatar(u) {
    return '<span class="rk-av">' + esc((u.fullName || "?").charAt(0).toUpperCase()) +
      (u.profileImageUrl ? '<img src="' + esc(u.profileImageUrl) + '" alt="">' : "") + "</span>";
  }

  function standings() {
    return Object.keys(users).filter(function (id) { return records[id]; }).map(function (id) {
      var r = records[id];
      return {
        id: id,
        user: users[id],
        points: (Number(r.highscore) || 0) + (Number(r.questPoints) || 0),
        time: typeof r.averageTime === "number" ? r.averageTime : Number.MAX_VALUE
      };
    }).sort(function (a, b) {
      return b.points - a.points || a.time - b.time || String(a.user.fullName).localeCompare(String(b.user.fullName));
    });
  }

  function name(s) {
    return s.id === me ? "You" : esc(s.user.fullName);
  }

  function render() {
    var list = users && records ? standings() : [];
    var msg = failed ? "Couldn't load the leaderboard." : !users || !records ? "Loading..." :
      !list.length ? "No ranks yet. Complete a quest in Mock to be first." : "";
    var html = '<h1 class="rk-title">🏆 Rank</h1>';
    if (!msg) {
      html += '<div class="rk-podium">' + [1, 0, 2].map(function (i) {
        var s = list[i];
        if (!s) return "<div></div>";
        return '<div class="rk-place p' + (i + 1) + '" data-id="' + esc(s.id) + '">' +
          (i === 0 ? '<div class="rk-crown">👑</div>' : "") + avatar(s.user) +
          "<b>" + (i + 1) + "</b><strong>" + name(s) + "</strong><small>" + s.points + " pts</small></div>";
      }).join("") + "</div>";
    }
    html += '<div class="rk-sheet">' + (msg ? '<p class="rk-msg">' + msg + "</p>" :
      list.slice(3).map(function (s, i) {
        return '<div class="rk-row' + (s.id === me ? " mine" : "") + '" data-id="' + esc(s.id) + '"><b>' + (i + 4) + "</b>" +
          avatar(s.user) + "<strong>" + name(s) + "</strong><small>" + s.points + " pts</small></div>";
      }).join("")) + "</div>";
    view.innerHTML = html;
  }

  function shareImage(pos, s) {
    var c = document.createElement("canvas");
    c.width = c.height = 1080;
    var x = c.getContext("2d");
    var g = x.createLinearGradient(0, 0, 1080, 1080);
    g.addColorStop(0, "#1f4aa8");
    g.addColorStop(1, "#7f66ea");
    x.fillStyle = g;
    x.fillRect(0, 0, 1080, 1080);
    x.fillStyle = "#fff";
    x.fillRect(70, 70, 940, 830);
    x.textAlign = "center";
    x.fillStyle = "#7f66ea";
    x.font = "bold 140px sans-serif";
    x.fillText("#" + pos, 540, 320);
    x.fillStyle = "#1b2140";
    x.font = "bold 64px sans-serif";
    x.fillText(s.user.fullName || "", 540, 540, 840);
    x.fillStyle = "#1f4aa8";
    x.font = "bold 90px sans-serif";
    x.fillText(s.points + " pts", 540, 720);
    x.fillStyle = "#fff";
    x.fillText("Durbar", 540, 1025);
    c.toBlob(function (blob) {
      var file = new File([blob], "rank.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(function () {});
      } else {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "rank.png";
        a.click();
      }
    });
  }

  view.addEventListener("click", function (e) {
    var el = e.target.closest("[data-id]");
    if (!el || el.dataset.id !== me) return;
    var list = standings();
    var i = list.findIndex(function (s) { return s.id === me; });
    shareImage(i + 1, list[i]);
  });

  function fail() {
    failed = true;
    render();
  }

  var started = false;
  auth.onAuthStateChanged(function (user) {
    if (!user || started) return;
    started = true;
    me = user.uid;
    render();
    colWatch("users", function (s) { users = s.val() || {}; render(); }, fail);
    colWatch("Rank", function (s) { records = s.val() || {}; render(); }, fail);
  });
})();