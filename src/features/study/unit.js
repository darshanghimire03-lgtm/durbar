(function () {
  var SVG_NS = "http://www.w3.org/2000/svg";
  var BOOK_PATH = "M4 5.5A1.5 1.5 0 0 1 5.5 4H9v15H5.5A1.5 1.5 0 0 1 4 17.5v-12zM9 4h6v15H9zM15 4h3.5A1.5 1.5 0 0 1 20 5.5v12a1.5 1.5 0 0 1-1.5 1.5H15zM9.8 19v1.8M14.2 19v1.8";
  var CHEVRON_PATH = "M9 5l7 7-7 7";
  var ADD_ROLES = ["professor", "moderator"];

  var listEl = document.getElementById("unitList");
  var comingSoonEl = document.getElementById("comingSoon");
  var subjectNameEl = document.getElementById("subjectName");
  var subEl = document.getElementById("unitSub");
  var addBtn = document.getElementById("addUnit");
  var emptyAdd = document.getElementById("emptyAdd");
  var emptyTitle = document.getElementById("emptyTitle");
  var emptyText = document.getElementById("emptyText");

  var subjectName = qs("subjectName") || "Subject";
  var subjectKey = qs("subjectKey") || sanitizeKey(subjectName);
  var canAdd = false;

  var addUrl = "/src/features/study/add-unit.html?subjectName=" + encodeURIComponent(subjectName) +
               "&subjectKey=" + encodeURIComponent(subjectKey);

  subjectNameEl.textContent = subjectName;
  document.title = "Durbar \u00B7 " + subjectName;

  function svgIcon(d, className) {
    var s = document.createElementNS(SVG_NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    if (className) s.setAttribute("class", className);
    var p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", d);
    s.appendChild(p);
    return s;
  }

  function clearSkeletons() {
    listEl.querySelectorAll(".skeleton").forEach(function (s) { s.remove(); });
  }

  function unitsLabel(n) {
    return n + (n === 1 ? " unit" : " units");
  }

  function paintEmpty() {
    emptyAdd.hidden = !canAdd;
    if (canAdd) emptyText.textContent = "Tap + to add the first unit for " + subjectName + ".";
  }

  function updateEmptyState(hasUnits) {
    listEl.style.display = hasUnits ? "" : "none";
    comingSoonEl.style.display = hasUnits ? "none" : "block";
    if (!hasUnits) paintEmpty();
  }

  function buildUnit(unit, index) {
    var notes = unit.notes || {};
    var noteCount = Object.keys(notes).length;
    var subtitle = noteCount === 1 ? "1 note" : (noteCount + " notes");

    var li = document.createElement("li");
    li.style.setProperty("--i", String(Math.min(index, 12)));

    var a = document.createElement("a");
    a.className = "unit-card";
    a.href = "/src/features/study/notes.html?unitId=" + encodeURIComponent(unit.id) +
             "&unitName=" + encodeURIComponent(unit.name) +
             "&subjectName=" + encodeURIComponent(subjectName) +
             "&subjectKey=" + encodeURIComponent(subjectKey);

    var icon = document.createElement("span");
    icon.className = "unit-icon";
    icon.appendChild(svgIcon(BOOK_PATH));
    var no = document.createElement("span");
    no.className = "unit-no";
    no.textContent = String(index + 1);
    icon.appendChild(no);

    var info = document.createElement("span");
    info.className = "unit-info";

    var name = document.createElement("div");
    name.className = "unit-name";
    name.textContent = unit.name;

    var count = document.createElement("div");
    count.className = "unit-count";
    count.textContent = subtitle;

    info.appendChild(name);
    info.appendChild(count);

    a.appendChild(icon);
    a.appendChild(info);
    a.appendChild(svgIcon(CHEVRON_PATH, "chevron"));
    li.appendChild(a);
    return li;
  }

  function setupAdd(user) {
    docGet("users/" + user.uid).then(function (snap) {
      var u = snap.val() || {};
      var role = String(u.role || "").trim().toLowerCase();
      var assigned = String(u.assignedSubject || "").trim();
      if (ADD_ROLES.indexOf(role) === -1 || !assigned) return;
      if (sanitizeKey(assigned).toLowerCase() !== String(subjectKey).toLowerCase()) return;
      canAdd = true;
      addBtn.href = addUrl;
      emptyAdd.href = addUrl;
      addBtn.hidden = false;
      if (comingSoonEl.style.display === "block") paintEmpty();
    }).catch(function () {});
  }

  auth.onAuthStateChanged(function (user) {
    if (user) setupAdd(user);
  });

  unitsGet(subjectKey)
    .then(function (snapshot) {
      var units = [];
      snapshot.forEach(function (child) {
        var v = child.val();
        if (v && typeof v === "object" && typeof v.name === "string") {
          if (!v.id) v.id = child.key;
          units.push(v);
        }
      });

      units.sort(function (a, b) {
        var diff = (a.createdAt || 0) - (b.createdAt || 0);
        if (diff !== 0) return diff;
        return String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
      });

      clearSkeletons();
      subEl.textContent = unitsLabel(units.length);

      if (units.length === 0) {
        updateEmptyState(false);
        return;
      }

      listEl.innerHTML = "";
      units.forEach(function (unit, index) {
        listEl.appendChild(buildUnit(unit, index));
      });
      updateEmptyState(true);
    })
    .catch(function (err) {
      console.error("loadUnits cancelled: " + err.message);
      clearSkeletons();
      subEl.textContent = "Units unavailable";
      emptyTitle.textContent = "Couldn't load units";
      emptyText.textContent = "Check your connection and try again.";
      listEl.style.display = "none";
      comingSoonEl.style.display = "block";
      emptyAdd.hidden = true;
    });
})();