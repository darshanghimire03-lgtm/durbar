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

  function row(action, icon, title, sub, end, cls) {
    return '<button type="button" class="row" data-action="' + action + '"><span class="icon ' + (cls || "") + '">' + icon +
      '</span><span class="grow ' + (cls || "") + '"><b>' + title + "</b><small>" + esc(sub) + '</small></span><span class="end">' + (end || "›") + "</span></button>";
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
        esc(data.fullName || "User") + "</h2><p>" + esc(user.email) + '</p><span class="chip">' + esc(cap(role())) + "</span></section>" +
        label("Settings") +
        card(row("personal", "👤", "Personal info", "Name, phone number and bio") +
          row("security", "🔒", "Password &amp; security", "Password, Google and privacy") +
          row("users", "👥", "Users", "See people using the app")) +
        label("Linked authentication") +
        card(row("", "✉️", "Email and password", user.email, state(password)) + row("", "🇬", "Google", "", state(google))) +
        label("Danger zone") +
        card(row("remove", "🗑️", "Delete account", "Permanently remove your account and data", "", "bad"));
    } else if (page === "personal") {
      var teaches = role() === "professor" || (role() === "moderator" && data.assignedSubject);
      app.innerHTML = card(
        row("name", "👤", "Name", data.fullName || "User") +
        row("phone", "📞", "Phone number", data.phone || "Add your phone number") +
        row("bio", "📝", "Bio", data.bio || "Add a short bio") +
        row("section", "🏫", "Section", sections().map(function (s) { return "Class 11 " + s; }).join(", ") || "Choose your section") +
        (teaches ? row("subject", "📚", "Assigned subject", data.assignedSubject || "Choose your subject") : ""));
    } else {
      app.innerHTML = card(
        row("password", "🔑", password ? "Change password" : "Create new password", password ? "Update the password you use to log in" : "Add a password to log in with your email") +
        row("verify", "✅", "Check password", password ? "Verify that your current password is correct" : "No password set yet") +
        row("google", "🇬", google ? "Google connected" : "Connect Google", google ? user.providerData.filter(function (p) { return p.providerId === "google.com"; })[0].email : "Log in with your Google account too")) +
        label("Privacy") +
        card(row("privacy", "👁️", "Who can see your phone number", PRIVACY[data.phonePrivacy] || PRIVACY.section));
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
    personal: function () { location.href = BASE + "Personal.html"; },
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
          var check = password ? reauth(f.v.value)
            : google ? user.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider())
            : user.getIdToken(true);
          check.then(function () { return db.collection("users").doc(user.uid).delete(); })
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