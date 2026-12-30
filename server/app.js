/*
 * PhotoShare 伺服器（Express）
 *   - 提供 public/ 裡的網頁檔案，以及 /api 資料介面
 *   - 權限、匿名、隱私全部由伺服器判斷，不依賴網頁上的按鈕
 */
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const { Binary } = require("mongodb");

const V = require("./lib/validate");
const { securityHeaders, ensureCsrf, csrfProtect, rateLimit } = require("./lib/security");
const { hashPassword, verifyPassword, dummyVerify, createSessions } = require("./lib/auth");
const { createHub } = require("./lib/sse");

const PUBLIC_DIR = path.join(__dirname, "..", "public");
const newId = () => crypto.randomBytes(12).toString("hex");   // 隨機 id：不含時間或順序，無法用 id 推測是誰、何時發的

function createApp({ db, secret, production = false }) {
  const app = express();
  const sessions = createSessions(db, { production });
  const hub = createHub();
  const C = name => db.collection(name);

  app.disable("x-powered-by");
  app.set("trust proxy", 1);                       // Render 前面有一層 proxy：用它轉來的 https 與 IP
  app.use(securityHeaders({ production }));
  if (production) {
    app.use((req, res, next) => {                   // 正式環境一律走 https
      if (req.secure || req.path === "/healthz") return next();
      res.redirect(301, "https://" + req.headers.host + req.originalUrl);
    });
  }

  /* ---------- 共用小工具 ---------- */
  const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const attachUser = wrap(async (req, res, next) => { req.user = await sessions.user(req); next(); });
  const requireUser = (req, res, next) => req.user ? next() : res.status(401).json({ error: "請先登入" });
  const ip = req => req.ip || "?";
  const authLimit = rateLimit({ windowMs: 15 * 60e3, max: 20, key: req => "a:" + ip(req), message: "嘗試次數太多了，請 15 分鐘後再試" });
  const loginEmailLimit = rateLimit({ windowMs: 15 * 60e3, max: 8, key: req => "e:" + String((req.body && req.body.email) || "").toLowerCase().slice(0, 80), message: "這個帳號嘗試登入太多次了，請 15 分鐘後再試" });
  const writeLimit = rateLimit({ windowMs: 60e3, max: 40, key: req => "w:" + (req.user ? req.user.uid : ip(req)), message: "操作太頻繁了，請稍後再試" });
  const log = (uid, action, detail) => C("logs").insertOne({ _id: newId(), uid, action, detail, at: Date.now() })
    .then(() => hub.notify([uid], "logs")).catch(() => {});
  // 交流留言的匿名代號：同一個人在同一則投稿底下固定，換一則投稿就完全不同；只有伺服器算得出來
  const aliasOf = (uid, postId) => crypto.createHmac("sha256", secret).update(uid + ":" + postId).digest("hex").slice(0, 12);
  const imageUrl = id => (id ? "/api/images/" + id : "");

  /* ---------- 回傳給瀏覽器的格式（公開資料不含任何作者資訊） ---------- */
  const pubPost = (p, me) => ({
    id: p._id, type: p.type, text: p.text || "", image: imageUrl(p.imageId), meta: p.meta || null,
    createdAt: p.createdAt, updatedAt: p.updatedAt || p.createdAt, edited: !!p.edited,
    mine: !!(me && p.ownerId === me.uid)
  });
  const pubComment = (c, me) => ({
    id: c._id, postId: c.postId, text: c.text, tag: c.tag, createdAt: c.createdAt,
    alias: c.alias, isAuthor: !!c.isAuthor, mine: !!(me && c.ownerId === me.uid)
  });
  const pubMessage = (m, me) => ({
    id: m._id, uid: m.fromId, author: m.fromName, to: m.toId, toName: m.toName,
    type: m.type, text: m.text || "", image: imageUrl(m.imageId), meta: m.meta || null,
    read: !!m.read, createdAt: m.createdAt, mine: m.fromId === me.uid
  });

  async function saveImage(img, scope, refId, viewers) {
    const id = newId();
    await C("images").insertOne({ _id: id, data: new Binary(img.buffer), mime: img.mime, size: img.size, scope, refId, viewers: viewers || [], createdAt: Date.now() });
    return id;
  }

  /* ---------- 健康檢查（Render 用） ---------- */
  app.get("/healthz", wrap(async (req, res) => {
    await db.command({ ping: 1 });
    res.json({ ok: true });
  }));

  /* ---------- 前端檔案 ---------- */
  // Vue 3 runtime 版（不含模板編譯器，不需要 unsafe-eval），從 node_modules 由自己的伺服器提供
  const vueFile = require.resolve("vue/dist/vue.runtime.global.prod.js");
  let vueBuf = null;
  app.get("/vendor/vue.runtime.global.prod.js", (req, res) => {
    if (!vueBuf) vueBuf = fs.readFileSync(vueFile);
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.end(vueBuf);
  });
  app.use(express.static(PUBLIC_DIR, {
    index: "index.html", dotfiles: "ignore",
    setHeaders(res, file) { if (file.endsWith(".html")) res.setHeader("Cache-Control", "no-cache"); }
  }));

  /* ---------- API ---------- */
  app.use("/api", (req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
  app.use("/api", express.json({ limit: "1600kb" }));
  app.use("/api", attachUser);
  app.use("/api", csrfProtect());

  // 目前登入狀態 + CSRF token
  app.get("/api/session", (req, res) => {
    const csrf = ensureCsrf(req, res, { production });
    res.json({ user: req.user, csrf });
  });

  app.post("/api/register", authLimit, wrap(async (req, res) => {
    const { name, email, password } = V.account(req.body, true);
    if (await C("users").findOne({ email }, { projection: { _id: 1 } })) throw new V.InputError("這個 Email 已經註冊過了，請直接登入", 409);
    const uid = newId();
    try {
      await C("users").insertOne({ _id: uid, email, name, pass: await hashPassword(password), createdAt: Date.now() });
    } catch (e) {
      if (e && e.code === 11000) throw new V.InputError("這個 Email 已經註冊過了，請直接登入", 409);
      throw e;
    }
    await sessions.start(res, uid);
    log(uid, "register", "建立帳號");
    res.status(201).json({ user: { uid, name, email } });
  }));

  app.post("/api/login", authLimit, loginEmailLimit, wrap(async (req, res) => {
    const { email, password } = V.account(req.body, false);
    const u = await C("users").findOne({ email });
    const ok = u ? await verifyPassword(password, u.pass) : await dummyVerify(password);
    if (!ok) throw new V.InputError("Email 或密碼不正確", 401);
    await sessions.start(res, u._id);
    log(u._id, "login", "登入");
    res.json({ user: { uid: u._id, name: u.name, email: u.email } });
  }));

  app.post("/api/logout", wrap(async (req, res) => {
    if (req.user) log(req.user.uid, "logout", "登出");
    await sessions.end(req, res);
    res.json({ ok: true });
  }));

  /* 投稿 */
  app.get("/api/posts", wrap(async (req, res) => {
    const list = await C("posts").find({}, { sort: { createdAt: -1 }, limit: 80 }).toArray();
    res.json(list.map(p => pubPost(p, req.user)));
  }));

  app.post("/api/posts", requireUser, writeLimit, wrap(async (req, res) => {
    const c = V.content(req.body, { requireImage: req.body && req.body.type === "image" });
    const id = newId(), now = Date.now();
    const imageId = c.image ? await saveImage(c.image, "post", id) : null;
    await C("posts").insertOne({ _id: id, ownerId: req.user.uid, type: c.type, text: c.text, imageId, meta: c.meta, createdAt: now, updatedAt: now, edited: false });
    hub.publish("posts");
    log(req.user.uid, "create", c.type === "image" ? "新增圖片" : "新增留言");
    res.status(201).json({ id });
  }));

  app.patch("/api/posts/:id", requireUser, writeLimit, wrap(async (req, res) => {
    const id = V.requireId(req.params.id, "投稿");
    const post = await C("posts").findOne({ _id: id });
    if (!post) throw new V.InputError("找不到這則投稿，可能已被刪除", 404);
    if (post.ownerId !== req.user.uid) throw new V.InputError("只能編輯自己的投稿", 403);
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const c = V.content({ type: post.type, text: body.text, image: body.image, meta: body.meta });
    const set = { text: c.text, updatedAt: Date.now(), edited: true };
    if (post.type === "image" && body.meta !== undefined) set.meta = c.meta;
    if (c.image) set.imageId = await saveImage(c.image, "post", id);
    await C("posts").updateOne({ _id: id }, { $set: set });
    if (c.image && post.imageId) await C("images").deleteOne({ _id: post.imageId });
    hub.publish("posts");
    log(req.user.uid, "update", "編輯投稿");
    res.json({ ok: true });
  }));

  app.delete("/api/posts/:id", requireUser, writeLimit, wrap(async (req, res) => {
    const id = V.requireId(req.params.id, "投稿");
    const post = await C("posts").findOne({ _id: id });
    if (!post) return res.json({ ok: true });
    if (post.ownerId !== req.user.uid) throw new V.InputError("只能刪除自己的投稿", 403);
    await C("posts").deleteOne({ _id: id });
    if (post.imageId) await C("images").deleteOne({ _id: post.imageId });
    await C("comments").deleteMany({ postId: id });
    hub.publish("posts"); hub.publish("comments");
    log(req.user.uid, "delete", "刪除投稿");
    res.json({ ok: true });
  }));

  /* 攝影交流留言 */
  app.get("/api/comments", wrap(async (req, res) => {
    const list = await C("comments").find({}, { sort: { createdAt: -1 }, limit: 400 }).toArray();
    res.json(list.reverse().map(c => pubComment(c, req.user)));
  }));

  app.post("/api/comments", requireUser, writeLimit, wrap(async (req, res) => {
    const c = V.comment(req.body);
    const post = await C("posts").findOne({ _id: c.postId }, { projection: { ownerId: 1 } });
    if (!post) throw new V.InputError("找不到這張照片，可能已被刪除", 404);
    const id = newId();
    await C("comments").insertOne({
      _id: id, postId: c.postId, ownerId: req.user.uid, text: c.text, tag: c.tag,
      alias: aliasOf(req.user.uid, c.postId), isAuthor: post.ownerId === req.user.uid, createdAt: Date.now()
    });
    hub.publish("comments");
    log(req.user.uid, "comment", "攝影交流留言");
    res.status(201).json({ id });
  }));

  app.delete("/api/comments/:id", requireUser, writeLimit, wrap(async (req, res) => {
    const id = V.requireId(req.params.id, "留言");
    const c = await C("comments").findOne({ _id: id }, { projection: { ownerId: 1 } });
    if (!c) return res.json({ ok: true });
    if (c.ownerId !== req.user.uid) throw new V.InputError("只能刪除自己的留言", 403);
    await C("comments").deleteOne({ _id: id });
    hub.publish("comments");
    res.json({ ok: true });
  }));

  /* 私訊：只有寄件人與收件人讀得到 */
  app.get("/api/directory", requireUser, wrap(async (req, res) => {
    const list = await C("users").find({}, { projection: { name: 1 }, sort: { name: 1 }, limit: 300 }).toArray();
    res.json(list.filter(u => u._id !== req.user.uid).map(u => ({ uid: u._id, name: u.name })));
  }));

  app.get("/api/messages", requireUser, wrap(async (req, res) => {
    const me = req.user.uid;
    const list = await C("messages").find({ $or: [{ toId: me }, { fromId: me }] }, { sort: { createdAt: -1 }, limit: 200 }).toArray();
    res.json(list.map(m => pubMessage(m, req.user)));
  }));

  app.post("/api/messages", requireUser, writeLimit, wrap(async (req, res) => {
    const body = req.body || {};
    const to = V.requireId(body.to, "收件人");
    if (to === req.user.uid) throw new V.InputError("不能寄給自己");
    const rcpt = await C("users").findOne({ _id: to }, { projection: { name: 1 } });
    if (!rcpt) throw new V.InputError("找不到這位收件人", 404);
    const c = V.content(body, { requireImage: body.type === "image" });
    const id = newId();
    const imageId = c.image ? await saveImage(c.image, "message", id, [req.user.uid, to]) : null;
    // 寄件人名稱一律用登入帳號的暱稱，不接受網頁傳來的名稱
    await C("messages").insertOne({
      _id: id, fromId: req.user.uid, fromName: req.user.name, toId: to, toName: rcpt.name,
      type: c.type, text: c.text, imageId, meta: c.meta, read: false, createdAt: Date.now()
    });
    hub.notify([req.user.uid, to], "messages");
    log(req.user.uid, "message", "寄出私訊給 " + rcpt.name);
    res.status(201).json({ id });
  }));

  app.post("/api/messages/:id/read", requireUser, wrap(async (req, res) => {
    const id = V.requireId(req.params.id, "私訊");
    const m = await C("messages").findOne({ _id: id });
    if (!m || m.toId !== req.user.uid) throw new V.InputError("找不到這則私訊", 404);
    if (!m.read) {
      await C("messages").updateOne({ _id: id }, { $set: { read: true } });
      hub.notify([m.fromId, m.toId], "messages");
    }
    res.json({ ok: true });
  }));

  app.delete("/api/messages/:id", requireUser, writeLimit, wrap(async (req, res) => {
    const id = V.requireId(req.params.id, "私訊");
    const m = await C("messages").findOne({ _id: id });
    if (!m) return res.json({ ok: true });
    if (m.fromId !== req.user.uid && m.toId !== req.user.uid) throw new V.InputError("找不到這則私訊", 404);
    await C("messages").deleteOne({ _id: id });
    if (m.imageId) await C("images").deleteOne({ _id: m.imageId });
    hub.notify([m.fromId, m.toId], "messages");
    res.json({ ok: true });
  }));

  /* 我的活動紀錄（只有本人） */
  app.get("/api/logs", requireUser, wrap(async (req, res) => {
    const list = await C("logs").find({ uid: req.user.uid }, { sort: { at: -1 }, limit: 40 }).toArray();
    res.json(list.map(l => ({ id: l._id, action: l.action, detail: l.detail, at: l.at })));
  }));

  /* 圖片：公開投稿的圖片所有人可看；私訊圖片只有寄件人與收件人 */
  app.get("/api/images/:id", wrap(async (req, res) => {
    if (!V.isId(req.params.id)) return res.status(404).end();
    const img = await C("images").findOne({ _id: req.params.id });
    if (!img) return res.status(404).end();
    const isPrivate = img.scope === "message";
    if (isPrivate && !(req.user && (img.viewers || []).includes(req.user.uid))) return res.status(404).end();
    const buf = Buffer.from(img.data.buffer || img.data);
    res.setHeader("Content-Type", img.mime);
    res.setHeader("Content-Length", buf.length);
    res.setHeader("Cache-Control", isPrivate ? "private, no-store" : "public, max-age=31536000, immutable");
    res.end(buf);
  }));

  /* 即時更新 */
  app.get("/api/events", hub.handler(req => Promise.resolve(req.user)));

  app.use("/api", (req, res) => res.status(404).json({ error: "找不到這個 API" }));

  /* 錯誤處理：只回傳可以給使用者看的訊息，不洩漏內部細節 */
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === "entity.too.large") return res.status(413).json({ error: "圖片太大了（最大 1 MB）" });
    if (err && err.type === "entity.parse.failed") return res.status(400).json({ error: "資料格式不正確" });
    if (err && err.expose) return res.status(err.status || 400).json({ error: err.message });
    console.error("[error]", req.method, req.path, err && err.message);
    res.status(500).json({ error: "伺服器發生錯誤，請稍後再試" });
  });

  app.locals.hub = hub;
  return app;
}

module.exports = { createApp };
