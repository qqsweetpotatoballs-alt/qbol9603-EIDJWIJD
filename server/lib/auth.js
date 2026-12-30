/*
 * 帳號：密碼用 scrypt 雜湊（Node 內建），登入狀態存在 sessions 集合
 *   - 資料庫只存「雜湊後的密碼」與「雜湊後的 session token」，不存明文
 *   - 瀏覽器只拿到 HttpOnly cookie，網頁上的 JavaScript 讀不到
 */
const crypto = require("crypto");
const { parseCookies, cookieString, addCookie } = require("./security");

const SID_COOKIE = "ps_sid";
const SESSION_DAYS = 14;
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function scrypt(password, salt, opts) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, opts.keylen, { N: opts.N, r: opts.r, p: opts.p, maxmem: 64 * 1024 * 1024 }, (err, key) => err ? reject(err) : resolve(key));
  });
}
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, SCRYPT);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), key.toString("base64")].join("$");
}
async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, N, r, p, saltB64, keyB64] = parts;
  const expected = Buffer.from(keyB64, "base64");
  const key = await scrypt(password, Buffer.from(saltB64, "base64"), { N: +N, r: +r, p: +p, keylen: expected.length });
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}
// 帳號不存在時也做一次雜湊，讓「帳號不存在」和「密碼錯誤」花的時間差不多
let dummyHash = null;
async function dummyVerify(password) {
  if (!dummyHash) dummyHash = await hashPassword("not-a-real-password");
  await verifyPassword(password, dummyHash);
  return false;
}

const tokenHash = t => crypto.createHash("sha256").update(t).digest("hex");

function createSessions(db, { production }) {
  const col = db.collection("sessions");
  return {
    async start(res, uid) {
      const token = crypto.randomBytes(32).toString("base64url");
      const now = Date.now();
      await col.insertOne({ _id: tokenHash(token), uid, createdAt: new Date(now), expiresAt: new Date(now + SESSION_DAYS * 864e5) });
      addCookie(res, cookieString(SID_COOKIE, token, { secure: production, maxAge: SESSION_DAYS * 86400 }));
    },
    async end(req, res) {
      const t = parseCookies(req)[SID_COOKIE];
      if (t) await col.deleteOne({ _id: tokenHash(t) });
      addCookie(res, cookieString(SID_COOKIE, "", { secure: production, maxAge: 0 }));
    },
    /* 讀取目前登入者；找不到或過期 → null */
    async user(req) {
      const t = parseCookies(req)[SID_COOKIE];
      if (!t || typeof t !== "string" || t.length > 100) return null;
      const s = await col.findOne({ _id: tokenHash(t) });
      if (!s || !(s.expiresAt > new Date())) return null;
      const u = await db.collection("users").findOne({ _id: s.uid }, { projection: { pass: 0 } });
      return u ? { uid: u._id, name: u.name, email: u.email } : null;
    }
  };
}

module.exports = { hashPassword, verifyPassword, dummyVerify, createSessions, SID_COOKIE };
