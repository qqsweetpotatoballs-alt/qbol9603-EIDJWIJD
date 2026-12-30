/*
 * 安全：HTTP 標頭、cookie、CSRF、次數限制
 * 全部用 Node 內建功能寫成，不另外安裝套件。
 */
const crypto = require("crypto");

/* ---------- cookie ---------- */
function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie;
  if (!raw) return out;
  raw.split(";").forEach(part => {
    const i = part.indexOf("=");
    if (i < 0) return;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && !(k in out)) { try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; } }
  });
  return out;
}
function cookieString(name, value, { maxAge, secure, httpOnly = true, sameSite = "Lax" } = {}) {
  let c = `${name}=${encodeURIComponent(value)}; Path=/; SameSite=${sameSite}`;
  if (httpOnly) c += "; HttpOnly";
  if (secure) c += "; Secure";
  if (maxAge !== undefined) c += `; Max-Age=${Math.floor(maxAge)}`;
  return c;
}
function addCookie(res, str) {
  const prev = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", prev ? [].concat(prev, str) : [str]);
}

/* ---------- 安全標頭 ---------- */
function securityHeaders({ production }) {
  const csp = [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    // AI：使用者自己的金鑰由瀏覽器直接連到這幾家 AI 服務（金鑰不經過本站伺服器）
    "connect-src 'self' https://api.anthropic.com https://api.openai.com https://generativelanguage.googleapis.com https://openrouter.ai",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ];
  if (production) csp.push("upgrade-insecure-requests");
  const value = csp.join("; ");
  return function (req, res, next) {
    res.setHeader("Content-Security-Policy", value);
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (production) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  };
}

/* ---------- CSRF：雙重提交（cookie + 標頭）＋ 檢查來源網域 ----------
 * 1. GET /api/session 會發一組隨機 token：放在 HttpOnly cookie，並在回應內容交給自己的網頁
 * 2. 之後的寫入請求要在標頭 X-CSRF-Token 帶上同一組 token；別的網站讀不到回應內容，所以偽造不了
 * 3. 有 Origin 標頭時，必須是本站網址 */
const CSRF_COOKIE = "ps_csrf";
function ensureCsrf(req, res, { production }) {
  const cookies = parseCookies(req);
  let t = cookies[CSRF_COOKIE];
  if (!t || !/^[A-Za-z0-9_-]{32,64}$/.test(t)) {
    t = crypto.randomBytes(24).toString("base64url");
    addCookie(res, cookieString(CSRF_COOKIE, t, { secure: production, sameSite: "Strict" }));
  }
  return t;
}
function csrfProtect() {
  return function (req, res, next) {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (origin) {
      const expected = `${req.protocol}://${req.headers.host}`;
      if (origin !== expected) return res.status(403).json({ error: "來源不正確，請重新整理頁面" });
    }
    const cookie = parseCookies(req)[CSRF_COOKIE] || "";
    const header = req.headers["x-csrf-token"];
    if (typeof header !== "string" || !cookie || header.length !== cookie.length ||
      !crypto.timingSafeEqual(Buffer.from(header), Buffer.from(cookie))) {
      return res.status(403).json({ error: "安全驗證失敗，請重新整理頁面後再試一次" });
    }
    next();
  };
}

/* ---------- 次數限制（記在記憶體；單一伺服器足夠） ---------- */
function rateLimit({ windowMs, max, key, message }) {
  const hits = new Map();
  const timer = setInterval(() => { const now = Date.now(); hits.forEach((v, k) => { if (v.reset <= now) hits.delete(k); }); }, Math.min(windowMs, 60000));
  if (timer.unref) timer.unref();
  return function (req, res, next) {
    const k = key(req);
    const now = Date.now();
    let h = hits.get(k);
    if (!h || h.reset <= now) { h = { n: 0, reset: now + windowMs }; hits.set(k, h); }
    h.n++;
    if (h.n > max) {
      res.setHeader("Retry-After", Math.ceil((h.reset - now) / 1000));
      return res.status(429).json({ error: message || "操作太頻繁了，請稍後再試" });
    }
    next();
  };
}

module.exports = { parseCookies, cookieString, addCookie, securityHeaders, ensureCsrf, csrfProtect, rateLimit, CSRF_COOKIE };
