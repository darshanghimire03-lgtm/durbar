(function () {
  var UI = window.MockUI;
  var root = document.getElementById("app");

  function open(subject) {
    location.href = "/src/features/mocks/sets.html?subject=" + encodeURIComponent(subject);
  }

  function home() {
    location.href = "/home/";
  }

  UI.professor(function (assigned) {
    var subject = assigned || new URLSearchParams(location.search).get("subject");
    if (!subject) {
      UI.list(root, "Choose subject", "Loading...", [], null, home);
      watchSubjects(function (names) {
        UI.list(root, "Choose subject", "Manage mock questions", names.map(function (n) {
          return { title: n, sub: "Units" };
        }), function (r) { open(r.title); }, home);
      });
      return;
    }

    var key = sanitizeKey(subject);
    var units = null;
    var counts = null;
    var back = assigned ? home : function () { location.href = "/src/features/mocks/sets.html"; };

    function render() {
      var rows = Object.keys(units || {}).map(function (id) {
        return { id: id, title: units[id].name || id, sub: ((counts || {})[id] || 0) + " questions" };
      });
      var sub = !units || !counts ? "Loading..." : rows.length ? "Choose a unit to manage questions" : "Add units in Notes first";
      UI.list(root, subject, sub, rows, function (r) {
        location.href = "/src/features/mocks/questions.html?" + new URLSearchParams({ subject: subject, unit: r.id, name: r.title });
      }, back);
    }

    function fail() {
      UI.toast("Couldn't load units");
    }

    render();
    colWatch(unitsPath(key), function (s) { units = s.val() || {}; render(); }, fail);
    docWatch("Mock/" + key, function (s) { counts = (s.val() || {}).units || {}; render(); }, fail);
  });
})();