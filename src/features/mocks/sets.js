M.start(function (s) {
  var subject = s.subject, units, counts;
  if (!subject) {
    if (s.isProf) M.subjects(true);
    else location.replace(M.BASE + "mock.html");
    return;
  }
  function draw() {
    if (!units || !counts) return;
    var tiles = [];
    units.forEach(function (d) {
      var n = counts[d.id] || 0;
      if (!s.isProf && !n) return;
      tiles.push(M.tile(d.data().name || d.id, n + " questions", function () {
        M.go(s.isProf ? "questions" : "test", { subject: subject, unit: d.id });
      }));
    });
    var sub = !tiles.length ? (s.isProf ? "Add units in Notes first" : "No unit tests yet")
      : (s.isProf ? "Choose a unit to manage questions" : "Unit wise mock tests");
    M.screen(subject, sub, s.assigned ? null : function () { M.go(s.isProf ? "sets" : "mock"); }, [M.grid(tiles)]);
  }
  fs.collection(unitsPath(sanitizeKey(subject))).onSnapshot(function (r) { units = r.docs; draw(); }, M.fail);
  M.subjectDoc(subject).onSnapshot(function (r) { counts = (r.data() || {}).units || {}; draw(); }, M.fail);
});