const admin = require("./_admin");

const SECTIONS = ["A", "B"];
const ALL_TOPICS = ["posts_all", "notes"].concat(SECTIONS.map((s) => "section_" + s));
const NOTE_ROLES = ["student", "captain"];
const MAX_TOKENS = 10;

function parseSections(raw) {
  const text = String(raw || "").trim().toUpperCase();
  const matches = text.match(/(?<![A-Z])[A-Z](?![A-Z])/g) || [];
  return [...new Set(matches.filter((s) => SECTIONS.includes(s)))];
}

function desiredTopics(user) {
  const topics = ["posts_all"];
  parseSections(user.section).forEach((s) => topics.push("section_" + s));
  const role = String(user.role || "").trim().toLowerCase();
  if (NOTE_ROLES.includes(role)) topics.push("notes");
  return topics;
}

async function syncTopics(token, desired) {
  const messaging = admin.messaging();
  const drop = ALL_TOPICS.filter((t) => !desired.includes(t));
  const results = await Promise.all(
    desired
      .map((t) => messaging.subscribeToTopic([token], t))
      .concat(drop.map((t) => messaging.unsubscribeFromTopic([token], t)))
  );
  const subscribed = results.slice(0, desired.length);
  return subscribed.every((r) => r.successCount > 0);
}

async function addToken(uid, token) {
  const fs = admin.firestore();
  const ref = fs.collection("users").doc(uid);
  const snap = await ref.get();
  if (!snap.exists) return { status: 200, body: { skipped: "no profile" } };

  const desired = desiredTopics(snap.data() || {});
  const ok = await syncTopics(token, desired);
  if (!ok) return { status: 400, body: { error: "invalid token" } };

  const others = await fs.collection("users").where("webPushTokens", "array-contains", token).get();
  const batch = fs.batch();
  others.docs.forEach((d) => {
    if (d.id !== uid) {
      batch.update(d.ref, { webPushTokens: admin.firestore.FieldValue.arrayRemove(token) });
    }
  });

  const stored = (Array.isArray(snap.get("webPushTokens")) ? snap.get("webPushTokens") : [])
    .filter((t) => typeof t === "string" && t && t !== token);
  stored.push(token);
  batch.update(ref, { webPushTokens: stored.slice(-MAX_TOKENS) });
  await batch.commit();

  return { status: 200, body: { topics: desired } };
}

async function removeToken(uid, token) {
  const ref = admin.firestore().collection("users").doc(uid);
  const snap = await ref.get();
  const stored = snap.exists && Array.isArray(snap.get("webPushTokens")) ? snap.get("webPushTokens") : [];
  if (!stored.includes(token)) return { status: 200, body: { skipped: "unknown token" } };

  await syncTopics(token, []);
  await ref.update({ webPushTokens: admin.firestore.FieldValue.arrayRemove(token) });
  return { status: 200, body: { removed: true } };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    return res.status(200).json({ vapidKey: process.env.FIREBASE_VAPID_KEY || "" });
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "method not allowed" });
  }

  let decoded;
  try {
    const header = req.headers.authorization || "";
    const idToken = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!idToken) return res.status(401).json({ error: "missing token" });
    decoded = await admin.auth().verifyIdToken(idToken);
  } catch (e) {
    return res.status(401).json({ error: "unauthorized" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const token = String(body.token || "");
    if (token.length < 20 || token.length > 4096) {
      return res.status(400).json({ error: "bad request" });
    }

    const result = body.action === "remove"
      ? await removeToken(decoded.uid, token)
      : await addToken(decoded.uid, token);

    return res.status(result.status).json(result.body);
  } catch (e) {
    console.error("push-register error", e);
    return res.status(500).json({ error: "server error", message: String(e && e.message) });
  }
};