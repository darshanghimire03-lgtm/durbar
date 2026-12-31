(function () {
  var FETCH_LIMIT = 150;
  var POST_LIMIT = 40;
  var LOAD_TIMEOUT_MS = 12000;
  var POST_TEMPLATE_URL = "/src/features/feed/post-item.html";
  var PROFILE_URL = "/src/features/profile/profile.html";

  var feed = document.getElementById("feed");
  var greetingEl = document.getElementById("greeting");
  var meAvatar = document.getElementById("meAvatar");

  var allPosts = [];
  var cards = {};
  var lastSig = "";
  var currentUid = "";
  var viewerSections = [];
  var postTemplate = null;
  var templatePromise = null;
  var userCache = {};
  var feedUnsub = null;
  var feedToken = 0;
  var feedReady = false;
  var loadTimer = null;

  var CAROUSEL_CSS = [
    ".post-photos.carousel{display:block;position:relative}",
    ".post-photos.carousel .track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none}",
    ".post-photos.carousel .track::-webkit-scrollbar{display:none}",
    ".post-photos.carousel .ph{flex:0 0 100%;aspect-ratio:1;max-height:440px;scroll-snap-align:start;scroll-snap-stop:always}",
    ".post-photos.carousel .count-pill{position:absolute;top:10px;right:10px;padding:4px 10px;border-radius:20px;background:rgba(12,31,74,.65);color:#fff;font-size:.78rem;font-weight:700;pointer-events:none}",
    ".post-photos.carousel .dots{position:absolute;left:0;right:0;bottom:10px;display:flex;justify-content:center;gap:5px;pointer-events:none}",
    ".post-photos.carousel .dots span{width:7px;height:7px;border-radius:7px;background:rgba(255,255,255,.55);box-shadow:0 0 3px rgba(0,0,0,.4);transition:width .2s}",
    ".post-photos.carousel .dots span.on{width:18px;background:#fff}",
    ".post-photos.carousel .nav{display:none;position:absolute;top:50%;transform:translateY(-50%);width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.9);color:#1f4aa8;font-size:1.3rem;cursor:pointer}",
    ".post-photos.carousel .nav.prev{left:8px}",
    ".post-photos.carousel .nav.next{right:8px}",
    "@media (hover:hover){.post-photos.carousel .nav{display:block}.post-photos.carousel .nav:disabled{display:none}}"
  ].join("");

  function addCarouselStyles() {
    if (document.getElementById("carouselStyles")) return;
    var style = document.createElement("style");
    style.id = "carouselStyles";
    style.textContent = CAROUSEL_CSS;
    document.head.appendChild(style);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function formatDate(ms) {
    if (!ms || typeof ms !== "number") return "";
    var d = new Date(ms);
    return d.toLocaleDateString("en-US", { month: "long" }) + " " + String(d.getDate()).padStart(2, "0");
  }

  function sectionsOf(value) {
    return String(value || "").split(",").map(function (s) {
      return s.replace(/^section/i, "").trim().toUpperCase();
    }).filter(Boolean);
  }

  function parsePrivacy(raw) {
    var s = String(raw === undefined || raw === null || raw === "" ? "everyone" : raw).trim().toLowerCase();
    if (s === "everyone") return { all: true, label: "" };
    var m = s.match(/^section\s*([a-z])$/);
    if (m) {
      var letter = m[1].toUpperCase();
      return { all: false, section: letter, label: "Section " + letter };
    }
    return null;
  }

  function canView(post) {
    if (post.authorUid && post.authorUid === currentUid) return true;
    var p = parsePrivacy(post.privacy);
    if (!p) return false;
    if (p.all) return true;
    return viewerSections.indexOf(p.section) !== -1;
  }

  function likeInfo(likes, uid) {
    if (likes && typeof likes === "object") {
      var keys = Object.keys(likes).filter(function (k) { return !!likes[k]; });
      return { count: keys.length, liked: !!uid && keys.indexOf(uid) !== -1 };
    }
    if (typeof likes === "number") return { count: likes, liked: false };
    return { count: 0, liked: false };
  }

  function photosOf(v) {
    var out = [];
    var raw = v.photos;
    if (Array.isArray(raw)) {
      out = raw;
    } else if (raw && typeof raw === "object") {
      out = Object.keys(raw).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) { return raw[k]; });
    }
    out = out.filter(function (u) { return typeof u === "string" && /^https?:\/\//i.test(u); });
    if (!out.length && typeof v.imageUrl === "string" && v.imageUrl) out = [v.imageUrl];
    return out;
  }

  function linkify(container, text) {
    var pattern = /(https?:\/\/[^\s]+)/g;
    var last = 0;
    var match;
    while ((match = pattern.exec(text)) !== null) {
      if (match.index > last) {
        container.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      var a = document.createElement("a");
      a.href = match[1];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = match[1];
      container.appendChild(a);
      last = match.index + match[1].length;
    }
    if (last < text.length) {
      container.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  function loadTemplate() {
    if (postTemplate) return Promise.resolve(postTemplate);
    if (templatePromise) return templatePromise;
    templatePromise = fetch(POST_TEMPLATE_URL).then(function (res) {
      if (!res.ok) throw new Error("template");
      return res.text();
    }).then(function (html) {
      var holder = document.createElement("template");
      holder.innerHTML = html.trim();
      var node = holder.content.firstElementChild;
      if (!node) throw new Error("template");
      postTemplate = node;
      return postTemplate;
    }).catch(function (err) {
      templatePromise = null;
      throw err;
    });
    return templatePromise;
  }

  function loadUser(uid) {
    if (!uid) return Promise.resolve({});
    if (!userCache[uid]) {
      userCache[uid] = docGet("users/" + uid).then(function (snap) {
        var u = snap.val() || {};
        return {
          name: typeof u.fullName === "string" ? u.fullName : "",
          photo: typeof u.profileImageUrl === "string" ? u.profileImageUrl : "",
          role: typeof u.role === "string" ? u.role : ""
        };
      }).catch(function () {
        delete userCache[uid];
        return {};
      });
    }
    return userCache[uid];
  }

  function openProfile(uid) {
    if (!uid) return;
    if (uid === currentUid) {
      location.href = PROFILE_URL;
      return;
    }
    location.href = PROFILE_URL + "?uid=" + encodeURIComponent(uid);
  }

  function makeProfileTarget(node, uid) {
    node.classList.add("linked");
    node.setAttribute("role", "link");
    node.setAttribute("tabindex", "0");
    node.addEventListener("click", function () {
      openProfile(uid);
    });
    node.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openProfile(uid);
      }
    });
  }

  function applyLike(btn, liked, count) {
    btn.classList.toggle("on", liked);
    btn.setAttribute("aria-pressed", liked ? "true" : "false");
    btn.querySelector(".count").textContent = String(count);
  }

  function toggleLike(postId, btn) {
    if (!currentUid || btn.disabled) return;
    var was = btn.classList.contains("on");
    var count = parseInt(btn.querySelector(".count").textContent, 10) || 0;
    applyLike(btn, !was, Math.max(0, count + (was ? -1 : 1)));
    btn.disabled = true;
    var likePath = ["likes", currentUid];
    var op = was ? deleteMapEntry("posts/" + postId, likePath) : setMapEntry("posts/" + postId, likePath, true);
    op.catch(function () {
      applyLike(btn, was, count);
    }).then(function () {
      btn.disabled = false;
    });
  }

  function photoCell(url) {
    var cell = el("div", "ph");
    var img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.src = url;
    cell.appendChild(img);
    cell.addEventListener("click", function () {
      window.open(url, "_blank", "noopener");
    });
    return cell;
  }

  function buildCarousel(box, photos) {
    addCarouselStyles();
    box.className = "post-photos carousel";

    var track = el("div", "track");
    var pill = el("span", "count-pill");
    var dots = el("div", "dots");
    var prev = el("button", "nav prev", "\u2039");
    var next = el("button", "nav next", "\u203a");
    prev.type = "button";
    next.type = "button";
    prev.setAttribute("aria-label", "Previous photo");
    next.setAttribute("aria-label", "Next photo");

    function update() {
      var total = track.children.length;
      if (!total) {
        box.hidden = true;
        return;
      }
      var index = track.clientWidth ? Math.round(track.scrollLeft / track.clientWidth) : 0;
      index = Math.max(0, Math.min(total - 1, index));
      while (dots.children.length > total) dots.lastChild.remove();
      while (dots.children.length < total) dots.appendChild(el("span"));
      Array.prototype.forEach.call(dots.children, function (dot, i) {
        dot.classList.toggle("on", i === index);
      });
      pill.textContent = (index + 1) + "/" + total;
      prev.disabled = index === 0;
      next.disabled = index === total - 1;
    }

    function move(step) {
      track.scrollBy({ left: step * track.clientWidth, behavior: "smooth" });
    }

    photos.forEach(function (url) {
      var cell = photoCell(url);
      cell.querySelector("img").onerror = function () {
        cell.remove();
        update();
      };
      track.appendChild(cell);
    });

    track.addEventListener("scroll", update, { passive: true });
    prev.addEventListener("click", function () { move(-1); });
    next.addEventListener("click", function () { move(1); });

    [track, pill, dots, prev, next].forEach(function (node) {
      box.appendChild(node);
    });
    update();
  }

  function buildPhotos(card, photos) {
    var box = card.querySelector(".post-photos");
    if (!box) return;
    if (!photos.length) {
      box.remove();
      return;
    }
    box.hidden = false;
    if (photos.length > 1) {
      buildCarousel(box, photos);
      return;
    }
    box.className = "post-photos n1";
    var cell = photoCell(photos[0]);
    cell.querySelector("img").onerror = function () {
      box.hidden = true;
    };
    box.appendChild(cell);
  }

  function buildPost(post) {
    var role = (post.authorRole || "").toLowerCase();
    var name = post.authorName || "Durbar User";
    var privacy = parsePrivacy(post.privacy);
    var dateLabel = formatDate(post.createdAt);
    var dateText = dateLabel;
    if (privacy && privacy.label) dateText = dateLabel ? dateLabel + " \u00b7 " + privacy.label : privacy.label;
    if (post.editedAt) dateText = dateText ? dateText + " \u00b7 edited" : "edited";

    var card = postTemplate.cloneNode(true);
    card.dataset.postId = post.id;

    var avatarBox = card.querySelector(".avatar");
    var whoBox = card.querySelector(".who");
    var avatarImg = card.querySelector(".avatar-img");
    var avatarInitial = card.querySelector(".avatar-initial");
    avatarInitial.textContent = name.charAt(0).toUpperCase();
    if (post.authorPhoto) {
      avatarImg.alt = name;
      avatarImg.onerror = function () {
        avatarImg.hidden = true;
        avatarInitial.hidden = false;
      };
      avatarImg.src = post.authorPhoto;
      avatarImg.hidden = false;
    } else {
      avatarInitial.hidden = false;
    }

    if (post.authorUid) {
      makeProfileTarget(avatarBox, post.authorUid);
      makeProfileTarget(whoBox, post.authorUid);
    }

    card.querySelector(".name").textContent = name;
    card.querySelector(".badge").classList.toggle("grey", role === "moderator");

    var roleEl = card.querySelector(".role");
    var dotEl = card.querySelector(".dot");
    var dateEl = card.querySelector(".date");
    if (role) {
      roleEl.textContent = role;
      roleEl.hidden = false;
    }
    if (dateText) {
      dateEl.textContent = dateText;
      dateEl.hidden = false;
    }
    dotEl.hidden = !(role && dateText);

    var body = card.querySelector(".post-text");
    var seeMore = card.querySelector(".see-more");
    if (post.text) {
      linkify(body, post.text);
      body.hidden = false;
      seeMore.addEventListener("click", function () {
        var collapsed = body.classList.toggle("clamped");
        seeMore.textContent = collapsed ? "See more" : "See less";
      });
      card._body = body;
      card._seeMore = seeMore;
    } else {
      seeMore.remove();
    }

    buildPhotos(card, post.photos);

    var info = likeInfo(post.likes, currentUid);
    var likeBtn = card.querySelector(".action.like");
    applyLike(likeBtn, info.liked, info.count);
    likeBtn.addEventListener("click", function () {
      toggleLike(post.id, likeBtn);
    });

    var commentCount = card.querySelector(".action.comment .count");
    if (commentCount) commentCount.textContent = String(post.commentCount);

    card.querySelector(".action.share").addEventListener("click", function () {
      var url = location.origin + "/post/" + encodeURIComponent(post.id);
      if (navigator.share) {
        navigator.share({ title: name + " on Durbar", url: url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).catch(function () {});
      }
    });

    card.querySelector(".action.comment").addEventListener("click", function () {
      location.href = "/src/features/feed/comment.html?postId=" + encodeURIComponent(post.id);
    });

    return card;
  }

  function showState(message, withRetry) {
    feed.textContent = "";
    var box = el("div", "state");
    box.appendChild(el("div", "", message));
    if (withRetry) {
      var btn = el("button", "retry-btn", "Retry");
      btn.type = "button";
      btn.addEventListener("click", function () {
        loadFeed();
      });
      box.appendChild(btn);
    }
    feed.appendChild(box);
  }

  function showSkeletons() {
    feed.textContent = "";
    feed.appendChild(el("div", "skeleton"));
    feed.appendChild(el("div", "skeleton"));
  }

  function sigOf(p) {
    return [p.id, p.privacy, p.text, p.editedAt, p.photos.join(","), p.authorName, p.authorPhoto, p.authorRole].join("|");
  }

  function patchCards(list) {
    list.forEach(function (p) {
      var card = cards[p.id];
      if (!card) return;
      var info = likeInfo(p.likes, currentUid);
      applyLike(card.querySelector(".action.like"), info.liked, info.count);
      var cc = card.querySelector(".action.comment .count");
      if (cc) cc.textContent = String(p.commentCount);
    });
  }

  function renderList(list) {
    feed.textContent = "";
    cards = {};
    var built = list.map(function (p) {
      var card = buildPost(p);
      cards[p.id] = card;
      return card;
    });
    built.forEach(function (card) {
      feed.appendChild(card);
    });
    requestAnimationFrame(function () {
      built.forEach(function (card) {
        if (card._body && card._body.scrollHeight > card._body.clientHeight + 2) {
          card._seeMore.classList.add("visible");
        }
      });
    });
  }

  function apply() {
    if (!feedReady) return;
    var list = allPosts;
    if (!list.length) {
      lastSig = "";
      cards = {};
      showState("No posts yet.", false);
      return;
    }
    var sig = list.map(sigOf).join("\n");
    if (sig === lastSig) {
      patchCards(list);
      return;
    }
    lastSig = sig;
    renderList(list);
  }

  function normalizePost(id, v, u) {
    return {
      id: id,
      authorUid: typeof v.authorUid === "string" ? v.authorUid : "",
      authorName: u.name || (typeof v.authorName === "string" ? v.authorName : ""),
      authorPhoto: u.photo || (typeof v.authorPhoto === "string" ? v.authorPhoto : ""),
      authorRole: (typeof v.authorRole === "string" && v.authorRole) || u.role || "",
      createdAt: typeof v.createdAt === "number" ? v.createdAt : 0,
      editedAt: typeof v.editedAt === "number" ? v.editedAt : 0,
      text: typeof v.text === "string" ? v.text : "",
      photos: photosOf(v),
      privacy: typeof v.privacy === "string" ? v.privacy : "",
      likes: v.likes !== undefined ? v.likes : v.likeCount,
      commentCount: v.comments && typeof v.comments === "object" ? Object.keys(v.comments).length : 0
    };
  }

  function onFeed(snap) {
    var token = ++feedToken;
    var raw = [];
    snap.forEach(function (child) {
      var v = child.val();
      if (v && typeof v === "object") raw.push({ id: child.key, v: v });
    });

    var visible = raw.filter(function (r) {
      return canView({
        authorUid: typeof r.v.authorUid === "string" ? r.v.authorUid : "",
        privacy: typeof r.v.privacy === "string" ? r.v.privacy : ""
      });
    });

    visible.sort(function (a, b) {
      return (b.v.createdAt || 0) - (a.v.createdAt || 0);
    });
    visible = visible.slice(0, POST_LIMIT);

    Promise.all([loadTemplate(), Promise.all(visible.map(function (r) {
      return loadUser(r.v.authorUid);
    }))]).then(function (results) {
      if (token !== feedToken) return;
      var users = results[1];
      allPosts = visible.map(function (r, i) {
        return normalizePost(r.id, r.v, users[i] || {});
      });
      feedReady = true;
      clearTimeout(loadTimer);
      apply();
    }).catch(function (err) {
      if (token !== feedToken) return;
      clearTimeout(loadTimer);
      console.error("Posts failed to render", err);
      showState("Couldn't load posts.", true);
    });
  }

  function loadFeed() {
    if (feedUnsub) {
      feedUnsub();
      feedUnsub = null;
    }
    feedReady = false;
    lastSig = "";
    cards = {};
    feedToken++;
    showSkeletons();
    clearTimeout(loadTimer);
    loadTimer = setTimeout(function () {
      if (!feedReady) showState("Couldn't load posts. Check your connection.", true);
    }, LOAD_TIMEOUT_MS);
    feedUnsub = colWatch("posts", onFeed, function (err) {
      clearTimeout(loadTimer);
      var code = err && (err.code || err.message) ? " (" + (err.code || err.message) + ")" : "";
      console.error("Posts failed to load", err);
      showState("Couldn't load posts" + code + ".", true);
    }, function (ref) {
      return ref.orderBy("createdAt", "desc").limit(FETCH_LIMIT);
    });
  }

  function loadProfile(user) {
    var fallbackName = user.displayName || (user.email ? user.email.split("@")[0] : "");
    greetingEl.textContent = fallbackName ? "Hi! " + fallbackName.split(" ")[0] : "Hi!";
    if (user.photoURL) meAvatar.src = user.photoURL;

    return docGet("users/" + user.uid).then(function (snap) {
      var u = snap.val() || {};
      viewerSections = sectionsOf(u.section);
      if (typeof u.fullName === "string" && u.fullName.trim()) {
        greetingEl.textContent = "Hi! " + u.fullName.trim().split(" ")[0];
      }
      if (typeof u.profileImageUrl === "string" && u.profileImageUrl) {
        meAvatar.src = u.profileImageUrl;
      }
    }).catch(function () {
      viewerSections = [];
    });
  }

  window.Tabs = window.Tabs || {};
  window.Tabs.home = {
    start: function (user) {
      currentUid = user.uid;
      showSkeletons();
      loadProfile(user).then(loadFeed);
    }
  };
})();