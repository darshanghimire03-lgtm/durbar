(function () {
  if (window.PostOptions) return;

  var SHEET_URL = "/src/features/feed/post-options-sheet.html";
  var CSS_URL = "/src/features/feed/post-options.css";
  var EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;
  var CRITICAL_CSS = "#poWrap{position:fixed;inset:0;z-index:90;display:flex;align-items:flex-end;justify-content:center;background:rgba(10,26,61,.45)}#poWrap[hidden]{display:none}#poSheet{width:100%;max-width:560px;max-height:88vh;overflow-y:auto;background:#fff;border-radius:28px 28px 0 0;padding:0 18px 20px}.po-view[hidden]{display:none}.po-toast{position:fixed;left:50%;bottom:32px;transform:translateX(-50%);background:#1b2540;color:#fff;padding:12px 20px;border-radius:24px;z-index:120;font:500 14px Inter,system-ui,sans-serif}.po-toast[hidden]{display:none}html.po-lock{overflow:hidden}";

  var wrap = null;
  var loading = null;
  var els = {};
  var state = { id: "", post: null, audience: "everyone", busy: false };
  var viewerSections = null;
  var toastEl = null;
  var toastTimer = null;

  function enc(v) {
    return encodeURIComponent(v);
  }

  function ensureCss() {
    if (!document.getElementById("poCrit")) {
      var style = document.createElement("style");
      style.id = "poCrit";
      style.textContent = CRITICAL_CSS;
      document.head.appendChild(style);
    }
    if (!document.getElementById("poCss")) {
      var link = document.createElement("link");
      link.id = "poCss";
      link.rel = "stylesheet";
      link.href = CSS_URL;
      document.head.appendChild(link);
    }
  }

  function toast(message) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "po-toast";
      toastEl.setAttribute("role", "status");
      toastEl.hidden = true;
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.hidden = true;
    }, 3200);
  }

  function pick(id) {
    var node = wrap.querySelector("#" + id);
    if (!node) throw new Error("post-options-sheet.html is missing #" + id);
    return node;
  }

  function collect() {
    els.main = pick("poMain");
    els.edit = pick("poEdit");
    els.confirm = pick("poConfirm");
    els.close = pick("poClose");
    els.share = pick("poShare");
    els.state = pick("poState");
    els.actions = pick("poActions");
    els.editBtn = pick("poEditBtn");
    els.editHint = pick("poEditHint");
    els.deleteBtn = pick("poDeleteBtn");
    els.editBack = pick("poEditBack");
    els.audience = pick("poAudience");
    els.text = pick("poText");
    els.chars = pick("poChars");
    els.note = pick("poEditNote");
    els.save = pick("poSave");
    els.confirmDelete = pick("poConfirmDelete");
    els.confirmCancel = pick("poConfirmCancel");
  }

  function showView(name) {
    els.main.hidden = name !== "main";
    els.edit.hidden = name !== "edit";
    els.confirm.hidden = name !== "confirm";
  }

  function shareUrl() {
    return location.origin + "/post/" + enc(state.id);
  }

  function shareText() {
    var text = state.post && typeof state.post.text === "string" ? state.post.text.trim() : "";
    if (text.length > 120) text = text.slice(0, 117) + "...";
    return text || "Check out this post on Durbar";
  }

  function copyText(value) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (e) {
        ok = false;
      }
      area.remove();
      if (ok) resolve();
      else reject(new Error("copy"));
    });
  }

  function popup(url) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function doShare(kind) {
    var url = shareUrl();
    var text = shareText();

    if (kind === "facebook") {
      popup("https://www.facebook.com/sharer/sharer.php?u=" + enc(url));
    } else if (kind === "whatsapp") {
      popup("https://wa.me/?text=" + enc(text + " " + url));
    } else if (kind === "x") {
      popup("https://twitter.com/intent/tweet?text=" + enc(text) + "&url=" + enc(url));
    } else if (kind === "telegram") {
      popup("https://t.me/share/url?url=" + enc(url) + "&text=" + enc(text));
    } else if (kind === "linkedin") {
      popup("https://www.linkedin.com/sharing/share-offsite/?url=" + enc(url));
    } else if (kind === "instagram") {
      copyText(url).then(function () {
        toast("Link copied. Paste it in Instagram.");
      }).catch(function () {
        toast("Couldn't copy the link.");
      });
      popup("https://www.instagram.com/");
    } else if (kind === "copy") {
      copyText(url).then(function () {
        toast("Link copied");
      }).catch(function () {
        toast("Couldn't copy the link.");
      });
    } else if (kind === "more") {
      if (navigator.share) {
        navigator.share({ title: "Durbar", text: text, url: url }).catch(function () {});
      } else {
        copyText(url).then(function () {
          toast("Link copied");
        }).catch(function () {
          toast("Couldn't copy the link.");
        });
      }
    }
  }

  function ownerOf(post) {
    var user = auth.currentUser;
    return !!user && !!post && post.authorUid === user.uid;
  }

  function timeLeft(post) {
    var created = post && typeof post.createdAt === "number" ? post.createdAt : 0;
    if (!created) return 0;
    return EDIT_WINDOW_MS - (now() - created);
  }

  function canEdit(post) {
    return ownerOf(post) && timeLeft(post) > 0;
  }

  function formatLeft(ms) {
    var total = Math.max(1, Math.ceil(ms / 60000));
    var h = Math.floor(total / 60);
    var m = total % 60;
    if (h > 0) return h + "h " + m + "m";
    return m + "m";
  }

  function photoCount(post) {
    var p = post && post.photos;
    if (Array.isArray(p)) return p.length;
    if (p && typeof p === "object") return Object.keys(p).length;
    return post && post.imageUrl ? 1 : 0;
  }

  function currentPrivacy(post) {
    var raw = String(post && post.privacy ? post.privacy : "everyone").trim().toLowerCase();
    var m = raw.match(/^section\s*([a-z])$/);
    return m ? "section " + m[1].toUpperCase() : "everyone";
  }

  function renderActions() {
    var post = state.post;
    els.state.hidden = true;
    if (!ownerOf(post)) {
      els.actions.hidden = true;
      return;
    }
    els.actions.hidden = false;
    var left = timeLeft(post);
    if (left > 0) {
      els.editBtn.disabled = false;
      els.editHint.textContent = "Editable for " + formatLeft(left) + " more";
    } else {
      els.editBtn.disabled = true;
      els.editHint.textContent = "Editing closes 24 hours after posting";
    }
  }

  function setBusy(value) {
    state.busy = value;
    els.save.disabled = value;
    els.save.textContent = value ? "Saving..." : "Save changes";
    els.text.disabled = value;
    els.confirmDelete.disabled = value;
    els.confirmDelete.textContent = value ? "Deleting..." : "Delete post";
    els.confirmCancel.disabled = value;
    Array.prototype.forEach.call(els.audience.querySelectorAll("button"), function (b) {
      b.disabled = value;
    });
  }

  function resetUi() {
    showView("main");
    els.state.hidden = false;
    els.state.textContent = "Loading options...";
    els.actions.hidden = true;
    els.text.value = "";
    els.chars.textContent = "0";
    els.note.textContent = "";
    setBusy(false);
  }

  function sectionsOf(value) {
    return String(value || "").split(",").map(function (s) {
      return s.replace(/^section/i, "").trim().toUpperCase();
    }).filter(Boolean);
  }

  function loadSections() {
    if (viewerSections) return Promise.resolve(viewerSections);
    var user = auth.currentUser;
    if (!user) return Promise.resolve([]);
    return docGet("users/" + user.uid).then(function (snap) {
      var u = snap.val() || {};
      viewerSections = sectionsOf(u.section);
      return viewerSections;
    }).catch(function () {
      return [];
    });
  }

  function renderAudience(sections) {
    var options = [{ value: "everyone", label: "Everyone" }];
    sections.forEach(function (s) {
      options.push({ value: "section " + s, label: "Section " + s });
    });
    if (!options.some(function (o) { return o.value === state.audience; })) {
      var letter = state.audience.replace(/^section\s*/, "").toUpperCase();
      options.push({ value: state.audience, label: "Section " + letter });
    }
    els.audience.textContent = "";
    options.forEach(function (opt) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "po-chip";
      btn.textContent = opt.label;
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", opt.value === state.audience ? "true" : "false");
      btn.addEventListener("click", function () {
        state.audience = opt.value;
        Array.prototype.forEach.call(els.audience.children, function (c) {
          c.setAttribute("aria-checked", c === btn ? "true" : "false");
        });
      });
      els.audience.appendChild(btn);
    });
  }

  function openEdit() {
    if (!state.post) return;
    if (!canEdit(state.post)) {
      toast("The 24 hour edit window has closed.");
      renderActions();
      return;
    }
    state.audience = currentPrivacy(state.post);
    els.text.value = typeof state.post.text === "string" ? state.post.text : "";
    els.chars.textContent = String(els.text.value.length);
    els.note.textContent = "You can edit this post for " + formatLeft(timeLeft(state.post)) + " more.";
    loadSections().then(function (sections) {
      renderAudience(sections);
      showView("edit");
      els.text.focus();
    });
  }

  function cardsOf(id) {
    return Array.prototype.filter.call(document.querySelectorAll(".post[data-post-id]"), function (c) {
      return c.dataset.postId === id;
    });
  }

  function applyEdit(id, patch) {
    cardsOf(id).forEach(function (card) {
      var body = card.querySelector(".post-text");
      if (body) {
        body.textContent = patch.text;
        body.hidden = !patch.text;
      }
      var dateEl = card.querySelector(".date");
      if (dateEl && !/edited$/.test(dateEl.textContent)) {
        dateEl.textContent = (dateEl.textContent ? dateEl.textContent + " \u00b7 " : "") + "edited";
        dateEl.hidden = false;
      }
    });
    document.dispatchEvent(new CustomEvent("durbar:post-updated", { detail: { id: id, patch: patch } }));
  }

  function removeCards(id) {
    cardsOf(id).forEach(function (card) {
      card.remove();
    });
    document.dispatchEvent(new CustomEvent("durbar:post-deleted", { detail: { id: id } }));
  }

  function close() {
    if (!wrap) return;
    wrap.hidden = true;
    document.documentElement.classList.remove("po-lock");
    state.id = "";
    state.post = null;
  }

  function save() {
    if (state.busy || !state.post) return;
    var text = els.text.value.trim();
    if (!text && photoCount(state.post) === 0) {
      toast("Write something first.");
      return;
    }
    if (!canEdit(state.post)) {
      toast("The 24 hour edit window has closed.");
      showView("main");
      renderActions();
      return;
    }
    var textChanged = text !== (state.post.text || "");
    var audienceChanged = state.audience !== currentPrivacy(state.post);
    if (!textChanged && !audienceChanged) {
      close();
      return;
    }
    var id = state.id;
    var patch = { text: text, privacy: state.audience, editedAt: now() };
    setBusy(true);
    fs.doc("posts/" + id).update(patch).then(function () {
      applyEdit(id, patch);
      toast("Post updated");
      close();
    }).catch(function (err) {
      setBusy(false);
      var denied = err && err.code === "permission-denied";
      toast(denied ? "Editing isn't allowed anymore for this post." : "Couldn't save. Try again.");
    });
  }

  function confirmDelete() {
    if (state.busy || !state.post || !ownerOf(state.post)) return;
    var id = state.id;
    setBusy(true);
    fs.doc("posts/" + id).delete().then(function () {
      removeCards(id);
      toast("Post deleted");
      close();
      if (/comment\.html$/.test(location.pathname)) {
        setTimeout(function () {
          location.replace("/");
        }, 600);
      }
    }).catch(function () {
      setBusy(false);
      toast("Couldn't delete. Try again.");
    });
  }

  function loadPost() {
    var id = state.id;
    return fs.doc("posts/" + id).get().then(function (doc) {
      if (id !== state.id) return;
      if (!doc.exists) {
        toast("This post no longer exists.");
        removeCards(id);
        close();
        return;
      }
      state.post = doc.data() || {};
      renderActions();
    }).catch(function () {
      if (id !== state.id) return;
      els.state.hidden = false;
      els.state.textContent = "Couldn't load options. Sharing still works.";
    });
  }

  function bind() {
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap && !state.busy) close();
    });
    els.close.addEventListener("click", close);
    els.share.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-share]");
      if (btn) doShare(btn.getAttribute("data-share"));
    });
    els.editBtn.addEventListener("click", function () {
      if (els.editBtn.disabled) {
        toast("The 24 hour edit window has closed.");
        return;
      }
      openEdit();
    });
    els.deleteBtn.addEventListener("click", function () {
      showView("confirm");
    });
    els.editBack.addEventListener("click", function () {
      if (state.busy) return;
      showView("main");
      renderActions();
    });
    els.text.addEventListener("input", function () {
      els.chars.textContent = String(els.text.value.length);
    });
    els.save.addEventListener("click", save);
    els.confirmCancel.addEventListener("click", function () {
      showView("main");
    });
    els.confirmDelete.addEventListener("click", confirmDelete);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && wrap && !wrap.hidden && !state.busy) close();
    });
  }

  function mount() {
    if (wrap) return Promise.resolve(wrap);
    if (loading) return loading;
    ensureCss();
    loading = fetch(SHEET_URL, { cache: "no-cache" }).then(function (res) {
      if (!res.ok) throw new Error("Couldn't load " + SHEET_URL + " (" + res.status + ")");
      return res.text();
    }).then(function (html) {
      var holder = document.createElement("div");
      holder.innerHTML = html.trim();
      var root = holder.firstElementChild;
      if (!root || root.id !== "poWrap") throw new Error("post-options-sheet.html must start with <div id=\"poWrap\" hidden>");
      wrap = root;
      document.body.appendChild(wrap);
      collect();
      bind();
      return wrap;
    }).catch(function (err) {
      loading = null;
      if (wrap) {
        wrap.remove();
        wrap = null;
      }
      throw err;
    });
    return loading;
  }

  function open(postId) {
    if (!postId) return Promise.resolve();
    return mount().then(function () {
      state.id = postId;
      state.post = null;
      resetUi();
      wrap.hidden = false;
      document.documentElement.classList.add("po-lock");
      els.close.focus();
      return loadPost();
    }).catch(function (err) {
      console.error("Post options failed", err);
      toast("Couldn't open post options: " + (err && err.message ? err.message : "try again"));
    });
  }

  document.addEventListener("click", function (e) {
    var target = e.target;
    var btn = target && target.closest ? target.closest(".post .menu-btn") : null;
    if (!btn) return;
    var card = btn.closest(".post");
    var id = card && card.dataset ? card.dataset.postId : "";
    if (!id) return;
    e.preventDefault();
    open(id);
  });

  ensureCss();

  window.PostOptions = { open: open, close: close };
})();