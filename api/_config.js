const DEFAULT_IMG_URL = "https://api.imgbb.com/1/upload";
const DEFAULT_FILES_URL = "https://api.cloudinary.com/v1_1";

function text(value) {
  return String(value || "").trim();
}

module.exports = async function readApiConfig() {
  const admin = require("./_admin");
  const snap = await admin.database().ref("config/api").get();
  const value = snap.val() || {};
  const img = value.img || {};
  const files = value.files || {};
  return {
    img: {
      baseUrl: text(img.baseUrl) || DEFAULT_IMG_URL,
      apiKey: text(img.apiKey)
    },
    files: {
      baseUrl: text(files.baseUrl) || DEFAULT_FILES_URL,
      cloudName: text(files.cloudName),
      preset: text(files.preset)
    }
  };
};