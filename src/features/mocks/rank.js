(function () {
  var users, records, started = false;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function note(text) {
    document.getElementById("rankList").replaceChildren(el("p", "rk-note", text));
  }

  function avatar(user) {
    var name = user.fullName || "?";
    if (!user.profileImageUrl) return el("span", "rk-pic", name.charAt(0).toUpperCase());
    var img = el("img", "rk-pic");
    img.src = user.profileImageUrl;
    img.alt = "";
    return img;
  }

  function share(position, item) {
    var text = "I'm #" + position + " on Durbar with " + item.points + " pts!";
    if (navigator.share) {
      navigator.share({ text: text, url: location.origin }).catch(function () {});
    } else {
      navigator.clipboard.writeText(text + " " + location.origin).then(function () {
        alert("Copied");
      });
    }
  }

  function draw() {
    if (!users || !records) return;
    var standings = users.filter(function (u) { return records[u.id]; }).map(function (u) {
      var r = records[u.id];
      return {
        id: u.id,
        user: u.data,
        name: u.data.fullName || "",
        points: (Number(r.highscore) || 0) + (Number(r.questPoints) || 0),
        time: typeof r.averageTime === "number" ? r.averageTime : Number.MAX_VALUE
      };
    }).sort(function (a, b) {
      return b.points - a.points || a.time - b.time || a.name.localeCompare(b.name);
    });
    if (!standings.length) return note("No ranks yet. Complete a quest in Mock to be first.");
    var me = auth.currentUser && auth.currentUser.uid;
    var list = document.getElementById("rankList");
    list.replaceChildren();
    standings.forEach(function (item, i) {
      var mine = item.id === me;
      var row = el("div", "rk-row" + (i < 3 ? " top" : "") + (mine ? " me" : ""));
      row.append(
        el("span", "rk-pos", ["🥇", "🥈", "🥉"][i] || String(i + 1)),
        avatar(item.user),
        el("b", "rk-name", mine ? "You" : item.name),
        el("span", "", item.points + " pts")
      );
      if (mine) {
        var button = el("button", "", "Share");
        button.type = "button";
        button.onclick = function () { share(i + 1, item); };
        row.append(button);
      }
      list.append(row);
    });
  }

  function fail() {
    started = false;
    note("Couldn't load the leaderboard.");
  }

  function show() {
    if (started) return;
    started = true;
    fs.collection("users").onSnapshot(function (snap) {
      users = snap.docs.map(function (d) { return { id: d.id, data: d.data() }; });
      draw();
    }, fail);
    fs.collection("Rank").onSnapshot(function (snap) {
      records = {};
      snap.forEach(function (d) { records[d.id] = d.data(); });
      draw();
    }, fail);
  }

  window.Tabs = window.Tabs || {};
  window.Tabs.rank = { show: show };
})();