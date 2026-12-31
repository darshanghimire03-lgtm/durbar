(function () {
  var ROLES = ["professor", "moderator"];

  var gate = document.getElementById("auGate");
  var form = document.getElementById("auForm");
  var backLink = document.getElementById("auBack");
  var ctxEl = document.getElementById("auCtx");
  var nameEl = document.getElementById("auName");
  var charsEl = document.getElementById("auChars");
  var suggestBtn = document.getElementById("auSuggest");
  var existingEl = document.getElementById("auExisting");
  var existCountEl = document.getElementById("auExistCount");
  var saveBtn = document.getElementById("auSave");
  var toastEl = document.getElementById("auToast");

  var subjectKey = qs("subjectKey") || "";
  var subjectName = qs("subjectName") || "";

  var currentUser = null;
  var existing = [];
  var busy = false;
  var started = false;
  var toastTimer = null;

  function backUrl() {
    if (!subjectKey) return "/#subject";
    return "/src/features/study/unit.html?subjectName=" + encodeURIComponent(subjectName || subjectKey) +
           "&subjectKey=" + encodeURIComponent(subjectKey);
  }

  backLink.href = backUrl();

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function toast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.hidden = true;
    }, 3200);
  }

  function norm(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function isTaken(name) {
    var wanted = norm(name).toLowerCase();
    return existing.some(function (n) { return norm(n).toLowerCase() === wanted; });
  }

  function denied(message) {
    gate.textContent = "";
    gate.appendChild(document.createTextNode(message));
    gate.appendChild(document.createElement("br"));
    var link = el("a", "", "Go back");
    link.href = backUrl();
    gate.appendChild(link);
    gate.hidden = false;
    form.hidden = true;
  }

  function updateSave() {
    saveBtn.disabled = busy || norm(nameEl.value).length < 2;
  }

  function setBusy(value) {
    busy = value;
    nameEl.disabled = value;
    saveBtn.textContent = value ? "Creating..." : "Create unit";
    updateSave();
  }

  function renderExisting() {
    existingEl.textContent = "";
    existCountEl.textContent = String(existing.length);
    if (!existing.length) {
      existingEl.appendChild(el("div", "au-none", "No units yet. This will be the first."));
      return;
    }
    existing.slice().sort(function (a, b) {
      return String(a).localeCompare(String(b), undefined, { numeric: true });
    }).forEach(function (name) {
      existingEl.appendChild(el("span", "au-chip", name));
    });
  }

  function renderSuggestion() {
    var n = existing.length + 1;
    var guess = "Unit " + n;
    while (isTaken(guess)) {
      n++;
      guess = "Unit " + n;
    }
    suggestBtn.textContent = "Use \"" + guess + "\"";
    suggestBtn.dataset.value = guess;
    suggestBtn.hidden = false;
  }

  function loadExisting() {
    return unitsGet(subjectKey).then(function (snap) {
      var names = [];
      snap.forEach(function (child) {
        var v = child.val();
        if (v && typeof v.name === "string") names.push(v.name);
      });
      existing = names;
      return names;
    });
  }

  function save() {
    if (busy || !currentUser) return;
    var name = norm(nameEl.value);
    if (name.length < 2) {
      toast("Enter a unit name.");
      nameEl.focus();
      return;
    }
    setBusy(true);
    loadExisting().then(function () {
      if (isTaken(name)) {
        toast("A unit with this name already exists.");
        setBusy(false);
        renderExisting();
        renderSuggestion();
        return null;
      }
      var unitId = newId(unitsPath(subjectKey));
      return fs.doc(unitPath(subjectKey, unitId)).set({
        id: unitId,
        name: name,
        createdAt: now(),
        createdBy: currentUser.uid,
        notes: {}
      }).then(function () {
        location.replace(backUrl());
      });
    }).catch(function (err) {
      setBusy(false);
      var denyCode = err && err.code === "permission-denied";
      toast(denyCode ? "You are not allowed to add units here." : "Couldn't create unit. Try again.");
    });
  }

  nameEl.addEventListener("input", function () {
    charsEl.textContent = String(nameEl.value.length);
    updateSave();
  });

  nameEl.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      save();
    }
  });

  suggestBtn.addEventListener("click", function () {
    nameEl.value = suggestBtn.dataset.value || "";
    charsEl.textContent = String(nameEl.value.length);
    updateSave();
    nameEl.focus();
  });

  saveBtn.addEventListener("click", save);

  backLink.addEventListener("click", function (e) {
    if (history.length > 1 && document.referrer && document.referrer.indexOf(location.host) !== -1) {
      e.preventDefault();
      history.back();
    }
  });

  function start(user) {
    if (started) return;
    started = true;
    currentUser = user;

    if (!subjectKey) {
      denied("Missing subject. Open this page from a subject's units.");
      return;
    }

    docGet("users/" + user.uid).then(function (snap) {
      var u = snap.val() || {};
      var role = String(u.role || "").trim().toLowerCase();
      var assigned = String(u.assignedSubject || "").trim();

      if (ROLES.indexOf(role) === -1) {
        denied("Only professors and moderators can add units.");
        return null;
      }
      if (!assigned) {
        denied("You don't have an assigned subject yet.");
        return null;
      }
      if (sanitizeKey(assigned).toLowerCase() !== String(subjectKey).toLowerCase()) {
        denied("You can only add units to your assigned subject (" + assigned + ").");
        return null;
      }

      subjectName = assigned;
      backLink.href = backUrl();
      ctxEl.textContent = assigned;

      return loadExisting().then(function () {
        renderExisting();
        renderSuggestion();
        gate.hidden = true;
        form.hidden = false;
        updateSave();
      });
    }).catch(function () {
      denied("Could not check your access. Try again.");
    });
  }

  auth.onAuthStateChanged(function (user) {
    if (user) start(user);
  });
})();