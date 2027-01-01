(function () {
  try { document.documentElement.dataset.theme = localStorage.getItem("durbar_theme") || "system"; } catch (e) {}

  var db = firebase.firestore();
  var page = document.body.dataset.page;
  var app = document.getElementById("app");
  var modal = document.getElementById("modal");
  var BASE = "/src/features/profile/";
  var PRIVACY = { section: "Only my section", professors: "Professors", everyone: "Everyone", only_me: "Only me" };
  var user = null;
  var data = {};
  var subjects = [];
  var submit = null;

  var PATHS = {
    person: "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z",
    lock: "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2z",
    mail: "M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z",
    trash: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM8 9h8v10H8V9zm7.5-5l-1-1h-5l-1 1H5v2h14V4z",
    phone: "M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z",
    edit: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
    school: "M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z",
    book: "M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z",
    key: "M12.65 10C11.83 7.67 9.61 6 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6c2.61 0 4.83-1.67 5.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z",
    check: "M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
    eye: "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z",
    next: "M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"
  };

  var GOOGLE = '<svg viewBox="0 0 48 48">' +
    '<path style="fill:#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
    '<path style="fill:#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
    '<path style="fill:#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
    '<path style="fill:#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

  function icon(name) {
    return name === "google" ? GOOGLE : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + PATHS[name] + '"/></svg>';
  }

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
  }

  function cap(v) { return v.charAt(0).toUpperCase() + v.slice(1); }
  function role() { return String(data.role || "student").trim().toLowerCase(); }
  function has(id) { return user.providerData.some(function (p) { return p.providerId === id; }); }
  function sections() { return String(data.section || "").toUpperCase().match(/\b[AB]\b/g) || []; }

  function toast(message) {
    var el = document.getElementById("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { el.classList.remove("show"); }, 3000);
  }

  function row(action, name, title, sub, end, cls) {
    return '<button type="button" class="row" data-action="' + action + '"><span class="icon ' + (cls || "") + '">' + icon(name) +
      '</span><span class="grow ' + (cls || "") + '"><b>' + title + "</b><small>" + esc(sub) + '</small></span><span class="end">' + (end || icon("next")) + "</span></button>";
  }

  function label(text) { return '<h2 class="label">' + text + "</h2>"; }
  function card(html) { return '<div class="card">' + html + "</div>"; }
  function state(linked) { return linked ? '<span class="ok">Linked</span>' : "Not linked"; }

  function render() {
    var password = has("password");
    var google = has("google.com");
    if (page === "account") {
      app.innerHTML =
        '<section class="hero"><img src="' + esc(data.profileImageUrl || user.photoURL || "/favicon.png") + '" alt="Profile photo"><h2>' +
        esc(data.fullName || "User") + "</h2><p>" + esc(user.email) + "</p><span>" + esc(cap(role())) + "</span></section>" +
        label("Settings") +
        card(row("personal", "person", "Personal info", "Name, phone number and bio") +
          row("security", "lock", "Password &amp; security", "Password, Google and privacy") +
          row("users", "person", "Users", "See people using the app")) +
        label("Linked authentication") +
        card(row("", "mail", "Email and password", user.email, state(password)) + row("", "google", "Google", "", state(google))) +
        label("Danger zone") +
        card(row("remove", "trash", "Delete account", "Permanently remove your account and data", "", "bad"));
    } else if (page === "personal") {
      var teaches = role() === "professor" || (role() === "moderator" && data.assignedSubject);
      app.innerHTML = card(
        row("name", "person", "Name", data.fullName || "User") +
        row("phone", "phone", "Phone number", data.phone || "Add your phone number") +
        row("bio", "edit", "Bio", data.bio || "Add a short bio") +
        row("section", "school", "Section", sections().map(function (s) { return "Class 11 " + s; }).join(", ") || "Choose your section") +
        (teaches ? row("subject", "book", "Assigned subject", data.assignedSubject || "Choose your subject") : ""));
    } else {
      app.innerHTML = card(
        row("password", "key", password ? "Change password" : "Create new password", password ? "Update the password you use to log in" : "Add a password to log in with your email") +
        row("verify", "check", "Check password", password ? "Verify that your current password is correct" : "No password set yet") +
        row("google", "google", google ? "Google connected" : "Connect Google", google ? user.providerData.filter(function (p) { return p.providerId === "google.com"; })[0].email : "Log in with your Google account too")) +
        label("Privacy") +
        card(row("privacy", "eye", "Who can see your phone number", PRIVACY[data.phonePrivacy] || PRIVACY.section));
    }
  }

  function dialog(title, text, body, button, handler, danger) {
    submit = handler;
    modal.innerHTML = '<form novalidate><h3>' + title + "</h3><p>" + text + "</p>" + body +
      '<div class="error" id="error"></div><div class="actions"><button type="button" data-action="close">Cancel</button>' +
      (button ? '<button class="' + (danger ? "danger" : "main") + '">' + button + "</button>" : "") + "</div></form>";
    if (!modal.open) modal.showModal();
  }

  function fail(message) { document.getElementById("error").textContent = message; }
  function field(name, hint, type, value, max) {
    return '<input class="field" name="' + name + '" type="' + type + '" placeholder="' + hint + '" value="' + esc(value) + '" maxlength="' + (max || 128) + '">';
  }
  function check(type, value, text, on) {
    return '<label class="check"><input type="' + type + '" name="pick" value="' + esc(value) + '"' + (on ? " checked" : "") + ">" + esc(text) + "</label>";
  }
  function picked(form) {
    return Array.from(form.querySelectorAll('[name="pick"]:checked'), function (i) { return i.value; });
  }

  function save(key, value, message) {
    var change = {};
    change[key] = value;
    db.collection("users").doc(user.uid).update(change).then(function () {
      data[key] = value;
      modal.close();
      render();
      toast(message);
    }).catch(function (e) { fail("Failed to update: " + e.message); });
  }

  function reauth(password) {
    return user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, password));
  }

  var actions = {
    close: function () { modal.close(); },
    personal: function () { location.href = BASE + "personal.html"; },
    security: function () { location.href = BASE + "p&s.html"; },
    users: function () {
      db.collection("users").get().then(function (snap) {
        var list = snap.docs.map(function (d) { return d.data(); }).sort(function (a, b) {
          return String(a.fullName).localeCompare(String(b.fullName));
        });
        dialog("Users", list.length + " people", '<input class="field" id="find" placeholder="Search name or role">' +
          list.map(function (u) {
            return '<div class="check person">' + esc(u.fullName || "User") + " · " + esc(u.role || "student") + "</div>";
          }).join(""));
      }).catch(function () { toast("Couldn't load users"); });
    },
    name: function () {
      dialog("Change name", "This is how others see you in Durbar.", field("v", "Full name", "text", data.fullName, 40), "Save", function (f) {
        var v = f.v.value.trim().replace(/\s+/g, " ");
        if (v.length < 2) return fail("Enter at least 2 characters");
        save("fullName", v, "Name updated");
      });
    },
    phone: function () {
      dialog("Phone number", "Enter your 10 digit mobile number (+977).", field("v", "98XXXXXXXX", "tel", String(data.phone || "").replace("+977", ""), 10), "Save", function (f) {
        var v = f.v.value.trim();
        if (!/^9\d{9}$/.test(v)) return fail("Enter a valid 10 digit number starting with 9");
        save("phone", "+977" + v, "Phone number updated");
      });
    },
    bio: function () {
      dialog("Edit bio", "Tell others a little about yourself.", '<textarea class="field" name="v" rows="4" maxlength="150">' + esc(data.bio) + "</textarea>", "Save", function (f) {
        save("bio", f.v.value.trim(), "Bio updated");
      });
    },
    section: function () {
      var many = role() === "professor";
      dialog("Section", many ? "Select the sections you teach." : "Select your section.", ["A", "B"].map(function (s) {
        return check(many ? "checkbox" : "radio", s, "Class 11 " + s, sections().indexOf(s) > -1);
      }).join(""), "Save", function (f) {
        var v = picked(f);
        if (!v.length) return fail("Select a section");
        save("section", v.join(","), "Section updated");
      });
    },
    subject: function () {
      if (role() !== "professor") return;
      dialog("Assigned subject", "Choose the subject you teach.", subjects.map(function (s) {
        return check("radio", s, s, s === data.assignedSubject);
      }).join(""), "Save", function (f) {
        var v = picked(f)[0];
        if (!v) return fail("Choose your subject");
        save("assignedSubject", v, "Subject updated");
      });
    },
    privacy: function () {
      dialog("Who can see your phone number", "", Object.keys(PRIVACY).map(function (k) {
        return check("radio", k, PRIVACY[k], k === (data.phonePrivacy || "section"));
      }).join(""), "Save", function (f) { save("phonePrivacy", picked(f)[0], "Privacy updated"); });
    },
    password: function () {
      var linked = has("password");
      dialog(linked ? "Change password" : "Create new password", "Use at least 6 characters.",
        (linked ? field("old", "Old password", "password", "") : "") + field("next", "New password", "password", "") + field("again", "Confirm password", "password", ""),
        "Save", function (f) {
          var next = f.next.value.trim();
          if (linked && !f.old.value) return fail("Enter your old password");
          if (next.length < 6) return fail("Password must be at least 6 characters");
          if (linked && next === f.old.value) return fail("New password must be different");
          if (next !== f.again.value.trim()) return fail("Passwords do not match");
          var job = linked
            ? reauth(f.old.value).then(function () { return user.updatePassword(next); })
            : user.linkWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, next));
          job.then(function () { return user.reload(); }).then(function () {
            user = auth.currentUser;
            modal.close();
            render();
            toast(linked ? "Password updated" : "Password connected to your account");
          }).catch(function (e) {
            fail(/wrong-password|invalid-credential|invalid-login/.test(e.code + e.message) ? "Old password is incorrect" : e.message);
          });
        });
    },
    verify: function () {
      if (!has("password")) return toast("Create a password first");
      dialog("Check password", "Enter your current password to verify it.", field("v", "Current password", "password", ""), "Verify", function (f) {
        if (!f.v.value) return fail("Enter your password");
        reauth(f.v.value).then(function () {
          modal.close();
          toast("Password is correct");
        }).catch(function () { fail("Incorrect password"); });
      });
    },
    google: function () {
      if (has("google.com")) return toast("Google is already connected");
      user.linkWithPopup(new firebase.auth.GoogleAuthProvider()).then(function () {
        user = auth.currentUser;
        render();
        toast("Google account connected");
      }).catch(function (e) { toast(e.message); });
    },
    remove: function () {
      var password = has("password");
      var google = !password && has("google.com");
      dialog("Delete account", "This will permanently delete your account.", password ? field("v", "Enter your password", "password", "") : "",
        google ? "Continue with Google" : "Delete", function (f) {
          if (password && !f.v.value) return fail("Enter your password");
          var verify = password ? reauth(f.v.value)
            : google ? user.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider())
            : user.getIdToken(true);
          verify.then(function () { return db.collection("users").doc(user.uid).delete(); })
            .then(function () { return user.delete(); })
            .then(function () { location.replace("/"); })
            .catch(function (e) { fail("Failed to delete account: " + e.message); });
        }, true);
    }
  };

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-action]");
    if (el && actions[el.dataset.action]) actions[el.dataset.action]();
  });

  modal.addEventListener("submit", function (e) {
    e.preventDefault();
    if (submit) submit(e.target);
  });

  modal.addEventListener("input", function (e) {
    if (e.target.id !== "find") return;
    var q = e.target.value.toLowerCase();
    modal.querySelectorAll(".person").forEach(function (p) {
      p.hidden = p.textContent.toLowerCase().indexOf(q) < 0;
    });
  });

  auth.onAuthStateChanged(function (u) {
    if (!u) return location.replace("/?next=" + encodeURIComponent(location.pathname));
    user = u;
    db.collection("users").doc(u.uid).get().then(function (snap) {
      data = snap.data() || {};
      render();
    }).catch(function () { toast("Couldn't load your account"); });
    db.collection("subjects").get().then(function (snap) {
      subjects = snap.docs.filter(function (d) { return !d.data().calendarOnly; }).map(function (d) { return d.data().name || d.id; });
    }).catch(function () {});
  });
})();