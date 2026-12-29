(function () {
  var deferred = null;
  var card = document.querySelector(".settings .group-card");
  var row = document.createElement("button");
  row.type = "button";
  row.className = "row";
  row.innerHTML = '<span class="row-icon"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H4zM9 20h6M12 8v5M9.5 11l2.5 2.5 2.5-2.5"/></svg></span><span class="row-text"><span class="row-label">Install web app</span><span class="row-sub">Add Durbar to your home screen</span></span>';
  card.appendChild(row);
  var sub = row.querySelector(".row-sub");

  if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) {
    sub.textContent = "Already installed";
    row.disabled = true;
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
  });

  window.addEventListener("appinstalled", function () {
    sub.textContent = "Installed";
    row.disabled = true;
  });

  row.addEventListener("click", function () {
    if (deferred) {
      deferred.prompt();
      deferred = null;
      return;
    }
    sub.textContent = /iphone|ipad|ipod/i.test(navigator.userAgent)
      ? "In Safari, tap Share, then Add to Home Screen"
      : "Open the browser menu, then tap Install app";
  });
})();