const admin = require("./_admin");

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.host;
  } catch (e) {
    return false;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }
  if (!sameOrigin(req)) {
    res.status(403).json({ error: "forbidden" });
    return;
  }

  const header = String(req.headers.authorization || "");
  const idToken = header.startsWith("Bearer ") ? header.slice(7) : "";
  const body = typeof req.body === "string" ? safeParse(req.body) : (req.body || {});
  const token = String(body.token || "");

  if (!idToken || !/^[A-Za-z0-9]{4,40}$/.test(token)) {
    res.status(400).json({ error: "bad_request" });
    return;
  }

  let uid;
  try {
    uid = (await admin.auth().verifyIdToken(idToken)).uid;
  } catch (e) {
    res.status(401).json({ error: "invalid_auth" });
    return;
  }

  try {
    // Invite links live in the Realtime Database: invite/proflinks/{token}/accessToken
    const snap = await admin.database().ref("invite/proflinks/" + token).get();
    const v = snap.val();
    if (!v || v.accessToken !== token) {
      res.status(403).json({ error: "invalid_invite" });
      return;
    }
    // Everything else stays in Firestore.
    await admin.firestore().doc("users/" + uid).set({ role: "professor" }, { merge: true });
    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "server_error" });
  }
};

function safeParse(text) {
  try { return JSON.parse(text); } catch (e) { return {}; }
}
