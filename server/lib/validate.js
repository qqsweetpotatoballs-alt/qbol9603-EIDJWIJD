/*
 * 輸入驗證：所有從瀏覽器來的資料，都在這裡檢查型別與長度
 *   - 只接受字串、數字、布林等基本型別，物件與陣列會被丟掉 → 防止 NoSQL injection（例如 {"$ne": ""}）
 *   - 字數限制沿用原本網站的規則
 */
const { placeCity } = require("../../public/js/place-city.js");

class InputError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; this.expose = true; }
}

const LIMITS = { postText: 120, commentText: 200, name: 16, email: 254, passwordMin: 6, passwordMax: 128 };
const TAGS = ["構圖", "光線", "手法", "器材", "後製", "提問", "共鳴"];
const ID_RE = /^[a-f0-9]{24}$/;

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isId = v => typeof v === "string" && ID_RE.test(v);
function requireId(v, what = "資料") { if (!isId(v)) throw new InputError(`找不到這筆${what}`, 404); return v; }

function account(body, isRegister) {
  if (!body || typeof body !== "object") throw new InputError("資料格式不正確");
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || email.length > LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError("請輸入正確的 Email");
  if (password.length < LIMITS.passwordMin) throw new InputError("密碼至少 6 個字元");
  if (password.length > LIMITS.passwordMax) throw new InputError("密碼太長了");
  const out = { email, password };
  if (isRegister) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) throw new InputError("請輸入暱稱");
    if (name.length > LIMITS.name) throw new InputError("暱稱最多 16 個字");
    out.name = name;
  }
  return out;
}

/* 照片資訊：只保留已知欄位；GPS 一律不存；地點預設只存縣市 */
function meta(m) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  const list = v => (Array.isArray(v) ? v : []).filter(x => typeof x === "string").map(x => x.trim().slice(0, 16)).filter(Boolean).slice(0, 6);
  const spec = {};
  const sp = m.spec && typeof m.spec === "object" && !Array.isArray(m.spec) ? m.spec : {};
  ["camera", "lens", "focal", "focal35", "aperture", "shutter", "iso"].forEach(k => { const v = str(sp[k], 40); if (v) spec[k] = v; });
  const placeDetail = m.placeDetail === true;
  const rawPlace = str(m.place, 40);
  let place = "";
  if (rawPlace) {
    if (placeDetail) place = rawPlace;
    else {
      place = placeCity(rawPlace);
      if (!place) throw new InputError("看不出這個地點在哪個縣市。請在地點前面加上縣市（例如「臺南市 · 安平」），或勾選「公開詳細地點」。");
    }
  }
  const takenAt = typeof m.takenAt === "string" && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(m.takenAt) ? m.takenAt : "";
  const sources = {};
  if (m.sources && typeof m.sources === "object" && !Array.isArray(m.sources)) {
    Object.keys(m.sources).slice(0, 12).forEach(k => { const v = str(m.sources[k], 8); if (v) sources[str(k, 16)] = v; });
  }
  const out = {
    takenAt, timeOfDay: str(m.timeOfDay, 8), place, angle: str(m.angle, 40),
    composition: list(m.composition), techniques: list(m.techniques), category: list(m.category),
    spec, ai: m.ai === true, sources
  };
  if (placeDetail && place) out.placeDetail = true;
  const has = out.takenAt || out.place || out.angle || out.timeOfDay || out.composition.length || out.techniques.length || out.category.length || Object.keys(spec).length;
  return has ? out : null;
}

/* 圖片：只接受 data URL 格式的 JPEG / PNG / WebP，並檢查檔案開頭的格式標記，最大 1 MB */
const IMAGE_MAX = 1024 * 1024;
function image(dataUrl) {
  if (typeof dataUrl !== "string") throw new InputError("請先選一張圖片");
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new InputError("只能上傳 JPEG、PNG 或 WebP 圖片");
  const buf = Buffer.from(m[2], "base64");
  if (!buf.length) throw new InputError("圖片是空的");
  if (buf.length > IMAGE_MAX) throw new InputError("圖片太大了（最大 1 MB）");
  const mime = sniff(buf);
  if (!mime) throw new InputError("圖片格式不正確");
  return { buffer: buf, mime, size: buf.length };
}
function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.slice(0, 4).toString("ascii") === "RIFF" && b.slice(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return "";
}

/* 投稿 / 私訊內容 */
function content(body, { requireImage } = {}) {
  if (!body || typeof body !== "object") throw new InputError("資料格式不正確");
  const type = body.type === "text" ? "text" : body.type === "image" ? "image" : "";
  if (!type) throw new InputError("投稿類型不正確");
  if (body.text !== undefined && typeof body.text !== "string") throw new InputError("文字格式不正確");
  const text = (body.text || "").trim();
  if (text.length > LIMITS.postText) throw new InputError(`留言最多 ${LIMITS.postText} 個字`);
  if (type === "text" && !text) throw new InputError("請寫點什麼再投稿");
  let img = null;
  if (type === "image" && (requireImage || (typeof body.image === "string" && body.image.startsWith("data:")))) img = image(body.image);
  return { type, text, image: img, meta: type === "image" ? meta(body.meta) : null };
}

function comment(body) {
  if (!body || typeof body !== "object") throw new InputError("資料格式不正確");
  const postId = requireId(body.postId, "照片");
  if (typeof body.text !== "string") throw new InputError("請寫點什麼");
  const text = body.text.trim();
  if (!text) throw new InputError("請寫點什麼");
  if (text.length > LIMITS.commentText) throw new InputError("交流留言最多 200 個字");
  const tag = TAGS.includes(body.tag) ? body.tag : "共鳴";
  return { postId, text, tag };
}

module.exports = { InputError, LIMITS, TAGS, isId, requireId, account, meta, image, content, comment };
