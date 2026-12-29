(function () {
  var SHARE_TEXT = "Join me on Durbar for notes, posts and mock tests made for students.";
  var INVITE_TEXT = "I'm using Durbar to study with my classmates. Join me!";
  var APK_PATH = "config/app_update/downloadUrl";

  var toastEl = document.getElementById("toast");
  var meAvatar = document.getElementById("meAvatar");
  var meName = document.getElementById("meName");
  var meRole = document.getElementById("meRole");
  var backBtn = document.getElementById("backBtn");
  var apkRow = document.getElementById("apkRow");
  var installRow = document.getElementById("installRow");
  var installSub = document.getElementById("installSub");

  var currentUser = null;
  var apkBusy = false;
  var installPrompt = null;

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 3000);
  }

  function capitalize(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
  }

  function shareLink(title, text) {
    var url = location.origin;
    if (navigator.share) {
      navigator.share({ title: title, text: text, url: url }).catch(function () {});
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text + " " + url).then(function () {
        showToast("Link copied");
      }).catch(function () {
        showToast("Couldn't copy the link");
      });
      return;
    }
    showToast("Sharing isn't supported on this device");
  }

  function loadMe(user) {
    meName.textContent = user.displayName || (user.email ? user.email.split("@")[0] : "Profile");
    if (user.photoURL) meAvatar.src = user.photoURL;

    docGet("users/" + user.uid).then(function (snap) {
      var u = snap.val() || {};
      if (typeof u.fullName === "string" && u.fullName.trim()) {
        meName.textContent = u.fullName.trim();
      }
      if (typeof u.role === "string") {
        meRole.textContent = capitalize(u.role.toLowerCase());
      }
      if (typeof u.profileImageUrl === "string" && u.profileImageUrl) {
        meAvatar.src = u.profileImageUrl;
      }
    }).catch(function () {});
  }

  function apkFileName(url) {
    var clean = String(url).split("#")[0].split("?")[0];
    var last = clean.substring(clean.lastIndexOf("/") + 1);
    try { last = decodeURIComponent(last); } catch (e) {}
    return /\.apk$/i.test(last) ? last : "Durbar.apk";
  }

  function startDownload(url) {
    var name = apkFileName(url);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast("Downloading " + name);
  }

  function downloadApk() {
    if (apkBusy) return;
    apkBusy = true;
    apkRow.disabled = true;

    rtdbGet(APK_PATH).then(function (snap) {
      var url = snap.val();
      url = typeof url === "string" ? url.trim() : "";
      if (!/^https?:\/\//i.test(url)) {
        showToast("The download link isn't available right now");
        return;
      }
      startDownload(url);
    }).catch(function () {
      showToast("Couldn't get the download link. Try again.");
    }).then(function () {
      apkBusy = false;
      apkRow.disabled = false;
    });
  }

  function isInstalled() {
    return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  }

  function markInstalled() {
    installSub.textContent = "Already installed";
    installRow.disabled = true;
  }

  function installApp() {
    if (installPrompt) {
      installPrompt.prompt();
      installPrompt = null;
      return;
    }
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    showToast(ios ? "Tap Share, then Add to Home Screen" : "Open the browser menu, then tap Install app");
  }

  if (isInstalled()) markInstalled();

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    installPrompt = e;
  });

  window.addEventListener("appinstalled", markInstalled);

  installRow.addEventListener("click", installApp);
  apkRow.addEventListener("click", downloadApk);

  document.getElementById("shareRow").addEventListener("click", function () {
    shareLink("Durbar", SHARE_TEXT);
  });

  document.getElementById("inviteRow").addEventListener("click", function () {
    shareLink("Join me on Durbar", INVITE_TEXT);
  });

  document.getElementById("logoutBtn").addEventListener("click", function () {
    if (typeof logout === "function") {
      logout();
    } else {
      auth.signOut().then(function () {
        location.href = "/";
      });
    }
  });

  backBtn.addEventListener("click", function (e) {
    if (document.referrer && document.referrer.indexOf(location.hostname) !== -1 && history.length > 1) {
      e.preventDefault();
      history.back();
    }
  });

  auth.onAuthStateChanged(function (user) {
    if (user && !currentUser) {
      currentUser = user;
      loadMe(user);
    }
  });

  setTimeout(function () {
    if (!auth.currentUser) {
      location.replace("/?next=" + encodeURIComponent(location.pathname));
    }
  }, 2500);
})();