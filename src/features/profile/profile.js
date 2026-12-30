(function () {
  var SVG_NS = "http://www.w3.org/2000/svg";
  var HEART_PATH = "M12 20.5l-1.2-1.08C6 15.2 3 12.5 3 9a4.6 4.6 0 0 1 4.7-4.7c1.6 0 3.1.8 4.3 2.2 1.2-1.4 2.7-2.2 4.3-2.2A4.6 4.6 0 0 1 21 9c0 3.5-3 6.2-7.8 10.42L12 20.5z";
  var LOAD_TIMEOUT_MS = 12000;
  var POST_TEMPLATE_URL = "/src/features/feed/post-item.html";
  var DEFAULT_AVATAR = "data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><circle cx='12' cy='8' r='4' fill='#1f3a8a'/><path d='M4 20c0-4 3.6-6 8-6s8 2 8 6z' fill='#1f3a8a'/></svg>");

  var avatarEl = document.getElementById("avatar");
  var bannerImg = document.getElementById("bannerImg");
  var nameEl = document.getElementById("name");
  var roleEl = document.getElementById("role");
  var badgeEl = document.getElementById("badge");
  var contentEl = document.getElementById("content");
  var toastEl = document.getElementById("toast");
  var fileInput = document.getElementById("fileInput");
  var avatarCam = document.getElementById("avatarCam");
  var bannerCam = document.getElementById("bannerCam");
  var editBtn = document.getElementById("editBtn");
  var msgBtn = document.getElementById("msgBtn");
  var shareBtn = document.getElementById("shareBtn");
  var ownView = document.getElementById("ownView");
  var otherView = document.getElementById("otherView");
  var backBtn = document.getElementById("backBtn");
  var otherFeed = document.getElementById("otherFeed");

  var currentUser = null;
  var displayName = "";
  var cache = { posts: null };
  var otherUid = "";
  var otherInfo = { name: "", role: "", photo: "", banner: "" };
  var otherPosts = [];
  var postTemplate = null;
  var templatePromise = null;
  var pendingTarget = "avatar";
  var isOwn = false;

  avatarEl.src = DEFAULT_AVATAR;
  avatarEl.onerror = function () {
    avatarEl.onerror = null;
    avatarEl.src = DEFAULT_AVATAR;
  };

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

  function formatDate(ms) {
    if (!ms || typeof ms !== "number") return "";
    var d = new Date(ms);
    return d.toLocaleDateString("en-US", { month: "long" }) + " " + String(d.getDate()).padStart(2, "0") + ", " + d.getFullYear();
  }

  function formatShortDate(ms) {
    if (!ms || typeof ms !== "number") return "";
    var d = new Date(ms);
    return d.toLocaleDateString("en-US", { month: "long" }) + " " + String(d.getDate()).padStart(2, "0");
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

  function dotsButton() {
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
    head.appendChild(dotsButton());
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

  function loadPosts() {
    if (!currentUser) return;
    if (cache.posts) {
      renderPosts(cache.posts);
      return;
    }
    showState("Loading...", false);
    withTimeout(fetchPosts(currentUser.uid)).then(function (list) {
      cache.posts = list;
      renderPosts(list);
    }).catch(function () {
      showState("Couldn't load posts.", true, loadPosts);
    });
  }

  function setBanner(url) {
    if (url) {
      bannerImg.onerror = function () {
        bannerImg.hidden = true;
      };
      bannerImg.onload = function () {
        bannerImg.hidden = false;
      };
      bannerImg.src = url;
      bannerImg.hidden = false;
    } else {
      bannerImg.hidden = true;
      bannerImg.removeAttribute("src");
    }
  }

  function setAvatar(url) {
    avatarEl.onerror = function () {
      avatarEl.onerror = null;
      avatarEl.src = DEFAULT_AVATAR;
    };
    avatarEl.src = url || DEFAULT_AVATAR;
  }

  function applyIdentity(name, role) {
    displayName = name || "Durbar User";
    nameEl.textContent = displayName;
    document.title = displayName + " \u00b7 Durbar";

    var roleText = capitalize((role || "").toLowerCase());
    roleEl.textContent = roleText;
    if (roleText) {
      badgeEl.style.display = "";
      badgeEl.setAttribute("class", "badge" + (roleText.toLowerCase() === "moderator" ? "" : " blue"));
    } else {
      badgeEl.style.display = "none";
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

  function buildFeedPost(post) {
    var role = (otherInfo.role || "").toLowerCase();
    var name = otherInfo.name || "Durbar User";
    var dateLabel = formatShortDate(post.createdAt);
    if (post.editedAt) dateLabel = dateLabel ? dateLabel + " \u00b7 edited" : "edited";

    var card = postTemplate.cloneNode(true);
    card.dataset.postId = post.id;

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
    } else {
      img.remove();
    }

    var info = likeCount(post);
    var likeBtn = card.querySelector(".action.like");
    likeBtn.classList.toggle("on", info.liked);
    likeBtn.querySelector(".count").textContent = String(info.count);

    card.querySelector(".action.comment").addEventListener("click", function () {
      location.href = "/src/features/feed/comment.html?postId=" + encodeURIComponent(post.id);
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

  function startOther(uid) {
    isOwn = false;
    otherUid = uid;
    ownView.hidden = true;
    otherView.hidden = false;
    avatarCam.hidden = true;
    bannerCam.hidden = true;
    editBtn.hidden = true;
    msgBtn.hidden = false;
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
        photo: typeof u.profileImageUrl === "string" ? u.profileImageUrl : "",
        banner: typeof u.bannerUrl === "string" ? u.bannerUrl : ""
      };
    }).catch(function () {}).then(function () {
      applyIdentity(otherInfo.name, otherInfo.role);
      setAvatar(otherInfo.photo);
      setBanner(otherInfo.banner);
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
    isOwn = true;
    ownView.hidden = false;
    otherView.hidden = true;
    avatarCam.hidden = false;
    bannerCam.hidden = false;
    editBtn.hidden = false;
    msgBtn.hidden = true;

    var fallbackName = user.displayName || (user.email ? user.email.split("@")[0] : "");
    applyIdentity(fallbackName, "");
    setAvatar(user.photoURL || "");

    docGet("users/" + user.uid).then(function (snap) {
      var u = snap.val() || {};
      applyIdentity(
        typeof u.fullName === "string" && u.fullName.trim() ? u.fullName.trim() : fallbackName,
        typeof u.role === "string" ? u.role : ""
      );
      setAvatar(typeof u.profileImageUrl === "string" && u.profileImageUrl ? u.profileImageUrl : (user.photoURL || ""));
      setBanner(typeof u.bannerUrl === "string" ? u.bannerUrl : "");
    }).catch(function () {});

    loadPosts();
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

  avatarCam.addEventListener("click", function () {
    if (!currentUser || !isOwn) return;
    pendingTarget = "avatar";
    fileInput.click();
  });

  bannerCam.addEventListener("click", function () {
    if (!currentUser || !isOwn) return;
    pendingTarget = "banner";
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

    var target = pendingTarget;
    var btn = target === "banner" ? bannerCam : avatarCam;
    var side = target === "banner" ? 1280 : 640;
    var field = target === "banner" ? "bannerUrl" : "profileImageUrl";

    btn.disabled = true;
    showToast("Uploading...");

    resizeImage(file, side).then(uploadToImgbb).then(function (url) {
      var patch = {};
      patch[field] = url;
      return fs.doc("users/" + currentUser.uid).set(patch, { merge: true }).then(function () {
        if (target === "banner") {
          setBanner(url);
          showToast("Banner updated");
        } else {
          setAvatar(url);
          showToast("Profile photo updated");
        }
      });
    }).catch(function (err) {
      showToast("Couldn't update: " + (err && err.message ? err.message : "try again"));
    }).then(function () {
      btn.disabled = false;
    });
  });

  msgBtn.addEventListener("click", function () {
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

  shareBtn.addEventListener("click", function () {
    if (!currentUser) return;
    if (isOwn) {
      shareProfile(currentUser.uid, displayName);
    } else {
      shareProfile(otherUid, otherInfo.name);
    }
  });

  document.addEventListener("durbar:post-deleted", function (e) {
    var id = e.detail && e.detail.id;
    if (!id) return;
    if (cache.posts) {
      cache.posts = cache.posts.filter(function (p) { return p.id !== id; });
      if (!ownView.hidden) renderPosts(cache.posts);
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
      if (!ownView.hidden) renderPosts(cache.posts);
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