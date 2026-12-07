const admin = require("./_admin");
const FALLBACK_SITE = "https://durbar-plus2.vercel.app";
const TICK_PATH = "M23 12l-2.44-2.79.34-3.69-3.61-.82-1.89-3.2L12 2.96 8.6 1.5 6.71 4.69 3.1 5.5l.34 3.7L1 12l2.44 2.79-.34 3.7 3.61.82L8.6 22.5l3.4-1.47 3.4 1.46 1.89-3.19 3.61-.82-.34-3.69L23 12zm-12.91 4.72l-3.8-3.81 1.48-1.48 2.32 2.33 5.85-5.87 1.48 1.48-7.33 7.35z";
const YT_ID_PATTERN = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shorten(text, max) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + "…" : clean;
}

function getSite(req) {
  const raw = String((req.headers && (req.headers["x-forwarded-host"] || req.headers.host)) || "");
  const host = raw.split(",")[0].trim().toLowerCase();
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/.test(host)) return FALLBACK_SITE;
  const proto = /^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https";
  return proto + "://" + host;
}

function cloudinaryImage(url, transform) {
  if (!url || url.indexOf("res.cloudinary.com") === -1 || url.indexOf("/image/upload/") === -1) return url;
  return url.replace("/image/upload/", "/image/upload/" + transform + "/");
}

function postPreviewImage(postImage) {
  if (!postImage) return "";
  return cloudinaryImage(postImage, "w_1200,h_630,c_fill,g_auto,q_auto,f_jpg");
}

async function getDocData(path) {
  try {
    const snap = await admin.firestore().doc(path).get();
    return snap.exists ? snap.data() || {} : null;
  } catch (e) {
    return null;
  }
}

function str(value) {
  return typeof value === "string" ? value : "";
}

function photoList(raw, single) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === "object") {
    list = Object.keys(raw)
      .sort(function (a, b) { return Number(a) - Number(b); })
      .map(function (k) { return raw[k]; });
  }
  list = list.filter(function (u) { return typeof u === "string" && /^https?:\/\//i.test(u); });
  if (!list.length && typeof single === "string" && /^https?:\/\//i.test(single)) list = [single];
  return list;
}

function isPublicPrivacy(raw) {
  const value = String(raw == null || raw === "" ? "everyone" : raw).trim().toLowerCase();
  return value === "everyone";
}

function toArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    return Object.keys(raw)
      .sort(function (a, b) { return Number(a) - Number(b); })
      .map(function (k) { return raw[k]; });
  }
  return [];
}

function sanitizeKey(raw) {
  return String(raw || "").replace(/[.#$\[\]]/g, "_");
}

function normalizeName(raw) {
  return String(raw || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function decodeParam(raw) {
  let value = String(raw || "");
  try { value = decodeURIComponent(value); } catch (e) {}
  return value.trim();
}

async function loadPost(id) {
  const data = await getDocData("posts/" + id);
  if (!data) return null;

  const authorUid = str(data.authorUid);
  const text = str(data.text);
  const photos = photoList(data.photos, data.imageUrl);
  const authorRole = str(data.authorRole);
  const createdAt = typeof data.createdAt === "number" ? data.createdAt : 0;
  const restricted = !isPublicPrivacy(data.privacy);

  if (!authorUid && !text && !photos.length) return null;

  let authorName = "";
  let role = authorRole;

  if (authorUid && /^[A-Za-z0-9_-]{1,128}$/.test(authorUid)) {
    const user = await getDocData("users/" + authorUid);
    if (user) {
      authorName = str(user.fullName);
      if (!role) role = str(user.role);
    }
  }

  return {
    authorName: authorName,
    authorRole: role,
    text: restricted ? "" : text,
    imageUrl: restricted ? "" : (photos[0] || ""),
    photoCount: restricted ? 0 : photos.length,
    restricted: restricted,
    createdAt: createdAt
  };
}

function buildNote(subjectName, subjectKey, unitDoc, noteId, note) {
  const unit = unitDoc.data() || {};
  const photos = toArray(note.photos)
    .map(function (p) { return p && typeof p === "object" ? str(p.url) : str(p); })
    .filter(function (u) { return /^https?:\/\//i.test(u); });
  const pdfs = toArray(note.pdfs).filter(function (p) { return p && typeof p === "object" && str(p.url); });
  const videos = toArray(note.youtubeLinks).filter(function (v) { return v && typeof v === "object"; });

  let videoId = "";
  for (let i = 0; i < videos.length && !videoId; i++) {
    videoId = str(videos[i].videoId);
    if (!videoId) {
      const m = YT_ID_PATTERN.exec(str(videos[i].url));
      if (m) videoId = m[1];
    }
  }

  return {
    id: noteId,
    title: str(note.title).trim(),
    description: str(note.description).trim(),
    photo: photos[0] || "",
    videoThumb: videoId ? "https://img.youtube.com/vi/" + videoId + "/hqdefault.jpg" : "",
    photoCount: photos.length,
    pdfCount: pdfs.length,
    videoCount: videos.length,
    unitId: unitDoc.id,
    unitName: str(unit.name).trim(),
    subjectName: subjectName,
    subjectKey: subjectKey
  };
}

async function loadNote(subjectName, unitName, noteId) {
  if (!subjectName || subjectName.length > 80 || subjectName.indexOf("/") !== -1) return null;

  const subjectKey = sanitizeKey(subjectName);
  if (subjectKey === "." || subjectKey === "..") return null;

  let docs = [];
  try {
    const snap = await admin.firestore().collection("units/" + subjectKey + "/unitItems").get();
    docs = snap.docs;
  } catch (e) {
    return null;
  }

  const wanted = normalizeName(unitName);
  const ordered = docs.slice().sort(function (a, b) {
    const aHit = normalizeName((a.data() || {}).name) === wanted ? 0 : 1;
    const bHit = normalizeName((b.data() || {}).name) === wanted ? 0 : 1;
    return aHit - bHit;
  });

  for (let i = 0; i < ordered.length; i++) {
    const data = ordered[i].data() || {};
    const notes = data.notes;
    if (notes && typeof notes === "object" && notes[noteId] && typeof notes[noteId] === "object") {
      return buildNote(subjectName, subjectKey, ordered[i], noteId, notes[noteId]);
    }
  }

  return null;
}

function capitalize(text) {
  const clean = String(text || "").trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase() : "";
}

async function loadUser(uid) {
  const data = await getDocData("users/" + uid);
  if (!data) return null;

  const name = str(data.fullName).trim();
  const photo = str(data.profileImageUrl);
  const role = str(data.role).trim();

  if (!name && !photo && !role) return null;

  return { name: name, photo: photo, role: role };
}

const baseStyle =
  "*{box-sizing:border-box;margin:0;padding:0}" +
  "body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:#eef1f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a}" +
  ".card{width:100%;max-width:480px;background:#fff;border-radius:20px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.1)}" +
  ".head{display:flex;align-items:center;gap:12px;margin-bottom:14px}" +
  ".avatar{width:48px;height:48px;border-radius:50%;object-fit:cover;flex-shrink:0}" +
  ".avatar.fallback{display:flex;align-items:center;justify-content:center;background:#1e4b7a;color:#fff;font-weight:800;font-size:20px}" +
  ".name{font-weight:800;font-size:16px}" +
  ".role{font-size:12px;color:#777;text-transform:capitalize;margin-top:2px}" +
  ".text{font-size:15px;line-height:1.55;color:#222;margin-bottom:14px;white-space:pre-wrap;word-break:break-word}" +
  ".media{width:100%;border-radius:14px;display:block;margin-bottom:14px;max-height:360px;object-fit:cover}" +
  ".tag{display:inline-block;background:#e8f0fe;color:#1e4b7a;font-size:12px;font-weight:700;padding:4px 12px;border-radius:999px;margin:0 6px 14px 0}" +
  ".note-title{font-weight:800;font-size:20px;line-height:1.3;margin-bottom:10px;word-break:break-word}" +
  ".btn{display:block;text-align:center;background:#111;color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:14px;border-radius:999px}" +
  ".brand{text-align:center;font-size:12px;color:#999;margin-top:12px}" +
  ".profile{text-align:center;padding:14px 0 22px}" +
  ".profile .avatar{width:112px;height:112px;margin:0 auto 16px;display:block;border:4px solid #eaf1fd}" +
  ".profile .avatar.fallback{display:flex;font-size:44px}" +
  ".profile .name-row{display:flex;align-items:center;justify-content:center;gap:8px}" +
  ".profile .name{font-size:24px;word-break:break-word}" +
  ".profile .role{font-size:15px;margin-top:6px}" +
  ".badge{width:24px;height:24px;flex-shrink:0}";

function metaTags(opts) {
  const hasImage = !!opts.image;
  const hasDescription = !!opts.description;
  return (hasDescription ? '<meta name="description" content="' + esc(opts.description) + '">' : "") +
    '<meta property="og:site_name" content="Durbar">' +
    '<meta property="og:type" content="' + opts.type + '">' +
    '<meta property="og:url" content="' + esc(opts.pageUrl) + '">' +
    '<meta property="og:title" content="' + esc(opts.title) + '">' +
    (hasDescription ? '<meta property="og:description" content="' + esc(opts.description) + '">' : "") +
    (hasImage
      ? '<meta property="og:image" content="' + esc(opts.image) + '">' +
        '<meta property="og:image:width" content="' + opts.imageWidth + '">' +
        '<meta property="og:image:height" content="' + opts.imageHeight + '">' +
        '<meta property="og:image:alt" content="' + esc(opts.title) + '">'
      : "") +
    '<meta name="twitter:card" content="' + opts.twitterCard + '">' +
    '<meta name="twitter:title" content="' + esc(opts.title) + '">' +
    (hasDescription ? '<meta name="twitter:description" content="' + esc(opts.description) + '">' : "") +
    (hasImage ? '<meta name="twitter:image" content="' + esc(opts.image) + '">' : "");
}

function wrapPage(site, title, meta, bodyHtml, redirectTo) {
  const safeJs = function (v) { return JSON.stringify(v).replace(/</g, "\\u003c"); };
  const script = redirectTo
    ? "<script>try{window.location.replace(" + safeJs(redirectTo) + ")}catch(e){window.location.href=" + safeJs(redirectTo) + "}</script>" +
      '<noscript><meta http-equiv="refresh" content="0;url=' + esc(redirectTo) + '"></noscript>'
    : "";
  return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
    "<title>" + esc(title) + "</title>" + meta +
    '<link rel="icon" href="' + esc(site + "/favicon.png") + '">' +
    "<style>" + baseStyle + "</style></head><body>" + bodyHtml + script + "</body></html>";
}

function circleImage(url, size) {
  if (!url) return "";
  if (url.indexOf("res.cloudinary.com") === -1 || url.indexOf("/image/upload/") === -1) return url;
  const dim = size || 400;
  return url.replace("/image/upload/", "/image/upload/w_" + dim + ",h_" + dim + ",c_fill,g_face/r_max/f_png/");
}

function possessive(name) {
  return name + "'s";
}

function renderPost(site, id, post) {
  const pageUrl = site + "/post/" + id;
  const target = id === "invalid" ? "/" : "/layout/comment.html?postId=" + encodeURIComponent(id);
  const name = post && post.authorName ? post.authorName : "Durbar User";
  const role = post && post.authorRole ? post.authorRole : "";
  const body = post ? shorten(post.text, 300) : "";
  const rawImage = post && post.imageUrl ? post.imageUrl : "";
  const postImagePage = rawImage ? cloudinaryImage(rawImage, "w_1200,h_630,c_fill,q_auto,f_jpg") : "";
  const hasImage = !!rawImage;
  const cardImage = !hasImage && body ? site + "/api/og?id=" + encodeURIComponent(id) : "";
  const image = hasImage ? postPreviewImage(rawImage) : cardImage;
  const title = post ? possessive(name) + " post on Durbar" : "Post on Durbar";
  const photoCount = post ? post.photoCount : 0;
  const restricted = !!(post && post.restricted);
  const description = cardImage ? "" : (body ||
    (restricted ? "Open this post in the Durbar app" :
    post ? (photoCount > 1 ? "Shared " + photoCount + " photos on Durbar" : hasImage ? "Shared a photo on Durbar" : "Shared a post on Durbar") :
    "Open this post in the Durbar app"));

  const html =
    '<div class="card">' +
    '<div class="head"><div><div class="name">' + esc(name) + "</div>" +
    (role ? '<div class="role">' + esc(role) + "</div>" : "") +
    "</div></div>" +
    (body ? '<p class="text">' + esc(body) + "</p>" : "") +
    (postImagePage ? '<img class="media" src="' + esc(postImagePage) + '" alt="">' : "") +
    (photoCount > 1 ? '<div class="tag">' + photoCount + " photos</div>" : "") +
    (restricted ? '<p class="text">This post is shared with a specific group on Durbar.</p>' : "") +
    '<a class="btn" href="' + esc(target) + '">View post</a>' +
    '<div class="brand">Durbar Learning Platform</div></div>';

  return wrapPage(site, title, metaTags({
    title: title,
    description: description,
    image: image,
    imageWidth: 1200,
    imageHeight: 630,
    pageUrl: pageUrl,
    type: "article",
    twitterCard: image ? "summary_large_image" : "summary"
  }), html, target);
}

function renderNote(site, subjectName, unitName, noteId, note) {
  const pageUrl = site + "/" + encodeURIComponent(subjectName) + "/" + encodeURIComponent(unitName) + "/" + encodeURIComponent(noteId);
  const target = note
    ? "/html/notes.html?unitId=" + encodeURIComponent(note.unitId) +
      "&unitName=" + encodeURIComponent(note.unitName || unitName) +
      "&subjectName=" + encodeURIComponent(note.subjectName) +
      "&subjectKey=" + encodeURIComponent(note.subjectKey) +
      "&noteId=" + encodeURIComponent(note.id)
    : "/";

  const shownSubject = note ? note.subjectName : subjectName;
  const shownUnit = note ? (note.unitName || unitName) : unitName;
  const noteTitle = note && note.title ? note.title : "Note";
  const title = note ? noteTitle + " · " + shownSubject + " on Durbar" : "Note on Durbar";

  const parts = [];
  if (note) {
    if (note.photoCount) parts.push(note.photoCount + (note.photoCount === 1 ? " photo" : " photos"));
    if (note.pdfCount) parts.push(note.pdfCount + (note.pdfCount === 1 ? " file" : " files"));
    if (note.videoCount) parts.push(note.videoCount + (note.videoCount === 1 ? " video" : " videos"));
  }

  const body = note ? shorten(note.description, 300) : "";
  const description = body || (note
    ? shownSubject + " · " + shownUnit + (parts.length ? " · " + parts.join(", ") : "")
    : "Open this note in the Durbar app");

  const rawImage = note ? (note.photo || note.videoThumb) : "";
  const image = rawImage && note.photo ? cloudinaryImage(rawImage, "w_1200,h_630,c_fill,g_auto,q_auto,f_jpg") : rawImage;
  const pagePhoto = image;

  const html =
    '<div class="card">' +
    (note
      ? '<div class="tag">' + esc(shownSubject) + "</div>" +
        '<div class="tag">' + esc(shownUnit) + "</div>"
      : "") +
    '<div class="note-title">' + esc(noteTitle) + "</div>" +
    (body ? '<p class="text">' + esc(body) + "</p>" : "") +
    (pagePhoto ? '<img class="media" src="' + esc(pagePhoto) + '" alt="">' : "") +
    (parts.length ? '<div class="tag">' + esc(parts.join(" · ")) + "</div>" : "") +
    (note ? "" : '<p class="text">This note could not be found.</p>') +
    '<a class="btn" href="' + esc(target) + '">' + (note ? "View note" : "Go to Durbar") + "</a>" +
    '<div class="brand">Durbar Learning Platform</div></div>';

  return wrapPage(site, title, metaTags({
    title: title,
    description: description,
    image: image,
    imageWidth: 1200,
    imageHeight: 630,
    pageUrl: pageUrl,
    type: "article",
    twitterCard: image ? "summary_large_image" : "summary"
  }), html, target);
}

function renderUser(site, id, user) {
  const defaultImage = site + "/favicon.png";
  const pageUrl = site + "/user/" + id;
  const target = id === "invalid" ? "/" : "/profile/?uid=" + encodeURIComponent(id);
  const name = user && user.name ? user.name : "Durbar User";
  const role = user ? capitalize(user.role) : "";
  const isModerator = role.toLowerCase() === "moderator";
  const photo = user && user.photo ? user.photo : "";
  const circle = circleImage(photo);
  const pagePhoto = photo ? cloudinaryImage(photo, "w_400,h_400,c_fill,g_face,q_auto,f_jpg") : "";
  const title = user ? name + " on Durbar" : "Profile on Durbar";
  const description = role ? role + " • View profile on Durbar" : "View profile on Durbar";
  const image = circle || defaultImage;

  const avatar = pagePhoto
    ? '<img class="avatar" src="' + esc(pagePhoto) + '" alt="">'
    : '<div class="avatar fallback">' + esc(name.charAt(0).toUpperCase()) + "</div>";

  const tick = role
    ? '<svg class="badge" viewBox="0 0 24 24" fill="' + (isModerator ? "#7b8190" : "#1d9bf0") + '"><path d="' + TICK_PATH + '"/></svg>'
    : "";

  const html =
    '<div class="card"><div class="profile">' + avatar +
    '<div class="name-row"><div class="name">' + esc(name) + "</div>" + tick + "</div>" +
    (role ? '<div class="role">' + esc(role) + "</div>" : "") +
    "</div>" +
    '<a class="btn" href="' + esc(target) + '">View profile</a>' +
    '<div class="brand">Durbar Learning Platform</div></div>';

  return wrapPage(site, title, metaTags({
    title: title,
    description: description,
    image: image,
    imageWidth: 400,
    imageHeight: 400,
    pageUrl: pageUrl,
    type: "profile",
    twitterCard: "summary"
  }), html, target);
}

module.exports = async function handler(req, res) {
  const site = getSite(req);
  const type = String((req.query && req.query.type) || "");
  let id = String((req.query && req.query.id) || "");
  try { id = decodeURIComponent(id); } catch (e) {}
  id = id.trim();

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.setHeader("Vary", "Host, X-Forwarded-Host");

  const validId = /^[A-Za-z0-9_-]{1,64}$/.test(id);

  if (type === "post") {
    const post = validId ? await loadPost(id) : null;
    res.status(200).send(renderPost(site, validId ? id : "invalid", post));
    return;
  }

  if (type === "note") {
    const subject = decodeParam(req.query && req.query.subject);
    const unit = decodeParam(req.query && req.query.unit);
    const note = validId && subject ? await loadNote(subject, unit, id) : null;
    res.status(200).send(renderNote(site, subject, unit, validId ? id : "invalid", note));
    return;
  }

  if (type === "card") {
    const empty = { name: "Durbar", photo: "", text: "Open this post in the Durbar app" };
    let card = empty;
    if (validId) {
      const post = await getDocData("posts/" + id);
      if (post) {
        const authorUid = str(post.authorUid);
        const text = str(post.text);
        const privacy = String(post.privacy == null || post.privacy === "" ? "everyone" : post.privacy).trim().toLowerCase();
        if (authorUid || text) {
          let name = "";
          let photo = "";
          if (authorUid && /^[A-Za-z0-9_-]{1,128}$/.test(authorUid)) {
            const user = await getDocData("users/" + authorUid);
            if (user) {
              name = str(user.fullName);
              photo = str(user.profileImageUrl);
            }
          }
          card = {
            name: name || "Durbar User",
            photo: photo,
            text: privacy !== "everyone" ? "Open this post in the Durbar app" : text
          };
        }
      }
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.status(200).send(JSON.stringify(card));
    return;
  }

  if (type === "user") {
    const validUid = /^[A-Za-z0-9_-]{1,128}$/.test(id);
    const user = validUid ? await loadUser(id) : null;
    res.status(200).send(renderUser(site, validUid ? id : "invalid", user));
    return;
  }

  res.status(404).send(wrapPage(site, "Durbar", "", '<div class="card"><p class="text">Page not found</p><a class="btn" href="/">Go to Durbar</a></div>', null));
};