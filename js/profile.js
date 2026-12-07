(function () {
  var SVG_NS = "http://www.w3.org/2000/svg";
  var HEART_PATH = "M12 20.5l-1.2-1.08C6 15.2 3 12.5 3 9a4.6 4.6 0 0 1 4.7-4.7c1.6 0 3.1.8 4.3 2.2 1.2-1.4 2.7-2.2 4.3-2.2A4.6 4.6 0 0 1 21 9c0 3.5-3 6.2-7.8 10.42L12 20.5z";
  var LOAD_TIMEOUT_MS = 12000;
  var POST_TEMPLATE_URL = "/html/item_post.html";
  var OPTIONS_URL = "/js/post-options.js";

  var avatarEl = document.getElementById("avatar");
  var nameEl = document.getElementById("name");
  var topTitleEl = document.getElementById("topTitle");
  var roleEl = document.getElementById("role");
  var badgeEl = document.getElementById("badge");
  var contentEl = document.getElementById("content");
  var toastEl = document.getElementById("toast");
  var changeBtn = document.getElementById("changeBtn");
  var changeLabel = document.getElementById("changeLabel");
  var fileInput = document.getElementById("fileInput");
  var tabs = document.querySelectorAll(".tab");
  var ownView = document.getElementById("ownView");
  var otherView = document.getElementById("otherView");
  var menuWrap = document.getElementById("menuWrap");
  var backBtn = document.getElementById("backBtn");
  var oAvatar = document.getElementById("oAvatar");
  var oName = document.getElementById("oName");
  var oRole = document.getElementById("oRole");
  var oBadge = document.getElementById("oBadge");
  var otherFeed = document.getElementById("otherFeed");

  var currentUser = null;
  var displayName = "";
  var activeTab = "posts";
  var cache = { posts: null };
  var otherUid = "";
  var otherInfo = { name: "", role: "", photo: "" };
  var otherPosts = [];
  var postTemplate = null;
  var templatePromise = null;
  var optionsPromise = null;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 3000);
  }

  function loadOptions() {
    if (window.PostOptions) return Promise.resolve(window.PostOptions);
    if (optionsPromise) return optionsPromise;
    optionsPromise = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = OPTIONS_URL;
      s.onload = function () {
        if (window.PostOptions) resolve(window.PostOptions);
        else reject(new Error("post-options.js did not initialise"));
      };
      s.onerror = function () {
        reject(new Error("Could not load " + OPTIONS_URL));
      };
      document.head.appendChild(s);
    }).catch(function (err) {
      optionsPromise = null;
      console.error(err);
      throw err;
    });
    return optionsPromise;
  }

  function openOptions(id) {
    loadOptions().then(function (api) {
      api.open(id);
    }).catch(function () {
      showToast("Couldn't open post options");
    });
  }

  function formatDate(ms) {
    if (!ms || typeof ms !== "number") return "";
    var d = new Date(ms);
    return d.toLocaleDateString("en-US", { month: "long" }) + " " + String(d.getDate()).padStart(2, "0") + ", " + d.getFullYear();
  }

  function capitalize(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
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

  function likeCount(post) {
    var l = post.likes;
    if (l && typeof l === "object") return { count: Object.keys(l).length, liked: !!currentUser && l[currentUser.uid] !== undefined && l[currentUser.uid] !== false };
    if (typeof l === "number") return { count: l, liked: false };
    if (typeof post.likeCount === "number") return { count: post.likeCount, liked: false };
    return { count: 0, liked: false };
  }

  function showState(message, withRetry, onRetry) {
    contentEl.textContent = "";
    var box = el("div", "state");
    box.appendChild(el("div", "", message));
    if (withRetry) {
      var btn = el("button", "retry-btn", "Retry");
      btn.type = "button";
      btn.addEventListener("click", onRetry);
      box.appendChild(btn);
    }
    contentEl.appendChild(box);
  }

  function dotsButton(postId) {
    var btn = el("button", "menu-btn");
    btn.type = "button";
    btn.setAttribute("aria-label", "More");
    btn.style.width = "36px";
    btn.style.height = "36px";
    btn.style.color = "#1c2333";
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.style.width = "22px";
    svg.style.height = "22px";
    svg.style.fill = "currentColor";
    svg.style.stroke = "none";
    [5, 12, 19].forEach(function (cy) {
      var c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", "12");
      c.setAttribute("cy", String(cy));
      c.setAttribute("r", "2");
      svg.appendChild(c);
    });
    btn.appendChild(svg);
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      openOptions(postId);
    });
    return btn;
  }

  function buildPost(post) {
    var card = el("article", "post");
    card.dataset.postId = post.id;

    var head = el("div", "post-own-head");
    head.style.display = "flex";
    head.style.alignItems = "center";
    head.style.justifyContent = "space-between";
    head.style.gap = "8px";
    head.style.margin = "-6px -8px 0 0";

    var date = formatDate(post.createdAt);
    if (post.editedAt) date = date ? date + " \u00b7 edited" : "edited";
    head.appendChild(el("div", "post-date", date));
    head.appendChild(dotsButton(post.id));
    card.appendChild(head);

    if (post.text) {
      var body = el("div", "post-text");
      linkify(body, post.text);
      card.appendChild(body);
    }

    if (post.imageUrl) {
      var img = document.createElement("img");
      img.className = "post-image";
      img.loading = "lazy";
      img.alt = "";
      img.src = post.imageUrl;
      img.onerror = function () {
        img.style.display = "none";
      };
      card.appendChild(img);
    }

    var info = likeCount(post);
    var foot = el("div", "post-foot");
    var heart = document.createElementNS(SVG_NS, "svg");
    heart.setAttribute("viewBox", "0 0 24 24");
    if (info.liked) heart.setAttribute("class", "liked");
    var p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", HEART_PATH);
    heart.appendChild(p);
    foot.appendChild(heart);
    foot.appendChild(el("span", "", String(info.count)));
    card.appendChild(foot);
    return card;
  }

  function renderPosts(posts) {
    if (!posts.length) {
      showState("No posts yet", false);
      return;
    }
    contentEl.textContent = "";
    var list = el("div", "post-list");
    posts.forEach(function (post) {
      list.appendChild(buildPost(post));
    });
    contentEl.appendChild(list);
  }

  function withTimeout(promise) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error("timeout"));
      }, LOAD_TIMEOUT_MS);
      promise.then(function (v) {
        clearTimeout(timer);
        resolve(v);
      }, function (e) {
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  function fetchPosts(uid) {
    return colGet("posts", function (ref) {
      return ref.where("authorUid", "==", uid);
    }).then(function (snap) {
      var list = [];
      snap.forEach(function (child) {
        var v = child.val();
        if (v && typeof v === "object") {
          var post = {};
          for (var k in v) post[k] = v[k];
          post.id = child.key;
          list.push(post);
        }
      });
      list.sort(function (a, b) {
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
      return list;
    });
  }

  function loadTab(tab) {
    if (!currentUser) return;
    var uid = currentUser.uid;

    if (cache[tab]) {
      renderPosts(cache[tab]);
      return;
    }

    showState("Loading...", false);

    withTimeout(fetchPosts(uid)).then(function (list) {
      cache[tab] = list;
      if (activeTab !== tab) return;
      renderPosts(list);
    }).catch(function () {
      if (activeTab !== tab) return;
      showState("Couldn't load " + tab + ".", true, function () {
        loadTab(tab);
      });
    });
  }

  function applyProfile(name, role, photo) {
    displayName = name || "Profile";
    nameEl.textContent = displayName;
    topTitleEl.textContent = displayName;
    document.title = displayName + " · Durbar";

    var roleText = capitalize((role || "").toLowerCase());
    roleEl.textContent = roleText;
    if (roleText) {
      badgeEl.style.display = "";
      badgeEl.setAttribute("class", "badge" + (roleText.toLowerCase() === "moderator" ? "" : " blue"));
    } else {
      badgeEl.style.display = "none";
    }

    if (photo) avatarEl.src = photo;
  }

  function formatShortDate(ms) {
    if (!ms || typeof ms !== "number") return "";
    var d = new Date(ms);
    return d.toLocaleDateString("en-US", { month: "long" }) + " " + String(d.getDate()).padStart(2, "0");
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

  function showFeedState(message, withRetry, onRetry) {
    otherFeed.textContent = "";
    var box = el("div", "state");
    box.appendChild(el("div", "", message));
    if (withRetry) {
      var btn = el("button", "retry-btn", "Retry");
      btn.type = "button";
      btn.addEventListener("click", onRetry);
      box.appendChild(btn);
    }
    otherFeed.appendChild(box);
  }

  function buildFeedPost(post) {
    var role = (otherInfo.role || "").toLowerCase();
    var name = otherInfo.name || "Durbar User";
    var dateLabel = formatShortDate(post.createdAt);
    if (post.editedAt) dateLabel = dateLabel ? dateLabel + " \u00b7 edited" : "edited";

    var card = postTemplate.cloneNode(true);
    card.dataset.postId = post.id;

    var menuBtn = card.querySelector(".menu-btn");
    if (menuBtn) {
      menuBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        openOptions(post.id);
      });
    }

    var avatarImg = card.querySelector(".avatar-img");
    var avatarInitial = card.querySelector(".avatar-initial");
    avatarInitial.textContent = name.charAt(0).toUpperCase();
    if (otherInfo.photo) {
      avatarImg.alt = name;
      avatarImg.onerror = function () {
        avatarImg.hidden = true;
        avatarInitial.hidden = false;
      };
      avatarImg.src = otherInfo.photo;
      avatarImg.hidden = false;
    } else {
      avatarInitial.hidden = false;
    }

    card.querySelector(".name").textContent = name;
    card.querySelector(".badge").classList.toggle("grey", role === "moderator");

    var roleNode = card.querySelector(".role");
    var dotNode = card.querySelector(".dot");
    var dateNode = card.querySelector(".date");
    if (role) {
      roleNode.textContent = role;
      roleNode.hidden = false;
    }
    if (dateLabel) {
      dateNode.textContent = dateLabel;
      dateNode.hidden = false;
    }
    dotNode.hidden = !(role && dateLabel);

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

    var img = card.querySelector(".post-image");
    if (post.imageUrl) {
      img.onerror = function () {
        img.hidden = true;
      };
      img.src = post.imageUrl;
      img.hidden = false;
    } else if (img) {
      img.remove();
    }

    var info = likeCount(post);
    var likeBtn = card.querySelector(".action.like");
    likeBtn.classList.toggle("on", info.liked);
    likeBtn.querySelector(".count").textContent = String(info.count);

    card.querySelector(".action.comment").addEventListener("click", function () {
      location.href = "/html/comment.html?postId=" + encodeURIComponent(post.id);
    });

    card.querySelector(".action.share").addEventListener("click", function () {
      var url = location.origin + "/post/" + encodeURIComponent(post.id);
      if (navigator.share) {
        navigator.share({ title: name + " on Durbar", url: url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () {
          showToast("Link copied");
        }).catch(function () {});
      }
    });

    return card;
  }

  function renderOtherFeed() {
    if (!otherPosts.length) {
      showFeedState("No posts yet", false);
      return;
    }
    otherFeed.textContent = "";
    var cards = otherPosts.map(buildFeedPost);
    cards.forEach(function (card) {
      otherFeed.appendChild(card);
    });
    requestAnimationFrame(function () {
      cards.forEach(function (card) {
        if (card._body && card._body.scrollHeight > card._body.clientHeight + 2) {
          card._seeMore.classList.add("visible");
        }
      });
    });
  }

  function loadOtherFeed() {
    showFeedState("Loading...", false);
    Promise.all([loadTemplate(), withTimeout(fetchPosts(otherUid))]).then(function (results) {
      otherPosts = results[1];
      renderOtherFeed();
    }).catch(function () {
      showFeedState("Couldn't load posts.", true, loadOtherFeed);
    });
  }

  function applyOther() {
    var name = otherInfo.name || "Durbar User";
    oName.textContent = name;
    topTitleEl.textContent = name;
    document.title = name + " · Durbar";

    var roleText = capitalize((otherInfo.role || "").toLowerCase());
    oRole.textContent = roleText;
    if (roleText) {
      oBadge.style.display = "";
      oBadge.setAttribute("class", "badge" + (roleText.toLowerCase() === "moderator" ? "" : " blue"));
    } else {
      oBadge.style.display = "none";
    }

    if (otherInfo.photo) {
      oAvatar.onerror = function () {
        oAvatar.onerror = null;
        oAvatar.src = "/favicon.png";
      };
      oAvatar.src = otherInfo.photo;
    }
  }

  function startOther(uid) {
    otherUid = uid;
    menuWrap.hidden = true;
    otherView.hidden = false;
    topTitleEl.textContent = "Profile";
    showFeedState("Loading...", false);

    backBtn.addEventListener("click", function (e) {
      if (history.length > 1) {
        e.preventDefault();
        history.back();
      }
    });

    docGet("users/" + uid).then(function (snap) {
      var u = snap.val() || {};
      otherInfo = {
        name: typeof u.fullName === "string" ? u.fullName.trim() : "",
        role: typeof u.role === "string" ? u.role : "",
        photo: typeof u.profileImageUrl === "string" ? u.profileImageUrl : ""
      };
    }).catch(function () {}).then(function () {
      applyOther();
      loadOtherFeed();
    });
  }

  function start(user) {
    currentUser = user;
    var targetUid = qs("uid");
    if (targetUid && targetUid !== user.uid) {
      startOther(targetUid);
      return;
    }
    ownView.hidden = false;
    var fallbackName = user.displayName || (user.email ? user.email.split("@")[0] : "");
    applyProfile(fallbackName, "", user.photoURL || "");

    docGet("users/" + user.uid).then(function (snap) {
      var u = snap.val() || {};
      applyProfile(
        typeof u.fullName === "string" && u.fullName.trim() ? u.fullName.trim() : fallbackName,
        typeof u.role === "string" ? u.role : "",
        typeof u.profileImageUrl === "string" && u.profileImageUrl ? u.profileImageUrl : (user.photoURL || "")
      );
    }).catch(function () {});

    loadTab(activeTab);
  }

  function resizeImage(file, maxSide) {
    var source = window.createImageBitmap
      ? createImageBitmap(file, { imageOrientation: "from-image" })
      : Promise.reject(new Error("unsupported"));

    return source.then(function (bmp) {
      var scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      var w = Math.round(bmp.width * scale);
      var h = Math.round(bmp.height * scale);
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          resolve(blob || file);
        }, "image/jpeg", 0.88);
      });
    }).catch(function () {
      return file;
    });
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var result = String(reader.result || "");
        resolve(result.split(",")[1] || "");
      };
      reader.onerror = function () {
        reject(new Error("Could not read image"));
      };
      reader.readAsDataURL(blob);
    });
  }

  function uploadToImgbb(blob) {
    return Promise.all([blobToBase64(blob), currentUser.getIdToken()]).then(function (parts) {
      if (!parts[0]) throw new Error("Empty image");
      return fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + parts[1]
        },
        body: JSON.stringify({ image: parts[0] })
      });
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data || !data.url) {
          throw new Error((data && data.error) || "Upload failed");
        }
        return data.url;
      });
    });
  }

  changeBtn.addEventListener("click", function () {
    if (!currentUser) return;
    fileInput.click();
  });

  fileInput.addEventListener("change", function () {
    var file = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (!file || !currentUser) return;

    if (!/^image\//.test(file.type)) {
      showToast("Please choose an image file");
      return;
    }

    changeBtn.disabled = true;
    changeLabel.textContent = "Uploading...";

    resizeImage(file, 640).then(uploadToImgbb).then(function (url) {
      return fs.doc("users/" + currentUser.uid).set({ profileImageUrl: url }, { merge: true }).then(function () {
        avatarEl.src = url;
        showToast("Profile photo updated");
      });
    }).catch(function (err) {
      showToast("Couldn't update photo: " + (err && err.message ? err.message : "try again"));
    }).then(function () {
      changeBtn.disabled = false;
      changeLabel.textContent = "Change profile";
    });
  });

  document.getElementById("msgBtn").addEventListener("click", function () {
    showToast("Messaging isn't available yet");
  });

  function profileShareUrl(uid) {
    return location.origin + "/durbar/user/" + encodeURIComponent(uid);
  }

  function shareProfile(uid, name) {
    var url = profileShareUrl(uid);
    var title = (name || "Durbar User") + " on Durbar";
    if (navigator.share) {
      navigator.share({ title: title, url: url }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function () {
        showToast("Link copied");
      }).catch(function () {});
    }
  }

  document.getElementById("oShareBtn").addEventListener("click", function () {
    shareProfile(otherUid, otherInfo.name);
  });

  document.getElementById("shareBtn").addEventListener("click", function () {
    shareProfile(currentUser.uid, displayName);
  });

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      tabs.forEach(function (t) {
        t.classList.remove("active");
      });
      tab.classList.add("active");
      activeTab = tab.getAttribute("data-tab");
      loadTab(activeTab);
    });
  });

  document.addEventListener("durbar:post-deleted", function (e) {
    var id = e.detail && e.detail.id;
    if (!id) return;
    if (cache.posts) {
      cache.posts = cache.posts.filter(function (p) { return p.id !== id; });
      if (!ownView.hidden && activeTab === "posts") renderPosts(cache.posts);
    }
    if (otherPosts.length) {
      otherPosts = otherPosts.filter(function (p) { return p.id !== id; });
      if (!otherView.hidden) renderOtherFeed();
    }
  });

  document.addEventListener("durbar:post-updated", function (e) {
    var id = e.detail && e.detail.id;
    var patch = e.detail && e.detail.patch;
    if (!id || !patch) return;
    function merge(list) {
      list.forEach(function (p) {
        if (p.id === id) {
          p.text = patch.text;
          p.privacy = patch.privacy;
          p.editedAt = patch.editedAt;
        }
      });
    }
    if (cache.posts) {
      merge(cache.posts);
      if (!ownView.hidden && activeTab === "posts") renderPosts(cache.posts);
    }
    if (otherPosts.length) {
      merge(otherPosts);
      if (!otherView.hidden) renderOtherFeed();
    }
  });

  auth.onAuthStateChanged(function (user) {
    if (user && !currentUser) start(user);
  });

  setTimeout(function () {
    if (!auth.currentUser) {
      location.replace("/?next=" + encodeURIComponent(location.pathname + location.search));
    }
  }, 2500);

})();