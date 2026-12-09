(function () {
  var ENDPOINT = "/api/notify";
  var MAX_ATTEMPTS = 3;
  var WAIT_MS = 3500;

  function attempt(body, count) {
    var user = auth.currentUser;
    if (!user) return Promise.resolve(false);
    return user.getIdToken(count > 0).then(function (token) {
      return fetch(ENDPOINT, {
        method: "POST",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + token
        },
        body: JSON.stringify(body)
      });
    }).then(function (res) {
      var retry = res.status === 401 || res.status >= 500;
      if (retry && count + 1 < MAX_ATTEMPTS) return attempt(body, count + 1);
      return res.ok;
    }).catch(function () {
      if (count + 1 < MAX_ATTEMPTS) return attempt(body, count + 1);
      return false;
    });
  }

  function send(body) {
    var timeout = new Promise(function (resolve) {
      setTimeout(function () { resolve(false); }, WAIT_MS);
    });
    return Promise.race([attempt(body, 0), timeout]);
  }

  window.Notify = {
    post: function (postId) {
      if (!postId) return Promise.resolve(false);
      return send({ type: "post", postId: String(postId) });
    },
    message: function (chatId, messageId) {
      if (!chatId || !messageId) return Promise.resolve(false);
      return send({ type: "message", chatId: String(chatId), messageId: String(messageId) });
    },
    groupMessage: function (groupId, messageId) {
      if (!groupId || !messageId) return Promise.resolve(false);
      return send({ type: "groupMessage", groupId: String(groupId), messageId: String(messageId) });
    },
    note: function (subjectKey, unitId, noteId) {
      if (!subjectKey || !unitId || !noteId) return Promise.resolve(false);
      return send({
        type: "note",
        subjectKey: String(subjectKey),
        unitId: String(unitId),
        noteId: String(noteId)
      });
    },
    event: function (year, month, eventType, eventId) {
      if (!year || !month || !eventType || !eventId) return Promise.resolve(false);
      return send({
        type: "event",
        year: Number(year),
        month: Number(month),
        eventType: String(eventType),
        eventId: String(eventId)
      });
    }
  };
})();