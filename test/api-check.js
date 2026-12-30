/*
 * API 自動檢查：權限、匿名、隱私、輸入驗證
 *   用法：先啟動伺服器，再執行  node test/api-check.js http://localhost:3000
 *   會建立 A、B、C 三個測試帳號（Email 隨機），請不要對正式網站執行。
 */
const BASE = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? "PASS " : "FAIL ") + name + (info && !ok ? "  → " + info : "")); };

// 1×1 JPEG
const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

function client(name) {
  const jar = {};
  let csrf = "";
  async function req(method, path, body, extra = {}) {
    const headers = Object.assign({ Accept: "application/json", Cookie: Object.entries(jar).map(([k, v]) => k + "=" + v).join("; ") }, extra.headers || {});
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET" && !extra.noCsrf) headers["X-CSRF-Token"] = csrf;
    const res = await fetch(BASE + path, { method, headers, body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined, redirect: "manual" });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (sc.length) api.lastSetCookie = sc;
    sc.forEach(c => { const [kv] = c.split(";"); const i = kv.indexOf("="); jar[kv.slice(0, i)] = kv.slice(i + 1); });
    let data = null; const text = await res.text(); try { data = JSON.parse(text); } catch (e) { data = text; }
    return { status: res.status, data, headers: res.headers, raw: text };
  }
  const api = {
    name, req, jar, lastSetCookie: [],
    async session() { const r = await req("GET", "/api/session"); csrf = r.data.csrf; return r; },
    async register() {
      await this.session();
      const email = `${name.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@test.tw`;
      this.email = email;
      const r = await req("POST", "/api/register", { name: "測試" + name, email, password: "pass-" + name + "-123" });
      this.user = r.data && r.data.user; this.registerCookies = api.lastSetCookie; await this.session(); return r;
    }
  };
  return api;
}

(async () => {
  const A = client("A"), B = client("B"), C = client("C"), anon = client("Anon");
  for (const x of [A, B, C]) { const r = await x.register(); check(`註冊 ${x.name}`, r.status === 201 && x.user && x.user.uid, JSON.stringify(r.data)); }
  await anon.session();

  // 密碼雜湊：回應與 cookie 都不含密碼
  check("註冊回應不含密碼", !JSON.stringify((await A.session()).data).includes("pass-A"));
  const sid = (A.registerCookies || []).find(c => c.startsWith("ps_sid="));
  check("登入 cookie 為 HttpOnly + SameSite（正式環境另加 Secure）", sid && /HttpOnly/.test(sid) && /SameSite=Lax/.test(sid), sid);

  // 登出再登入
  let r = await A.req("POST", "/api/logout", {});
  check("登出", r.status === 200);
  r = await A.session(); check("登出後未登入", r.data.user === null);
  r = await A.req("POST", "/api/login", { email: A.email, password: "wrong-password" });
  check("錯誤密碼被拒絕", r.status === 401);
  r = await A.req("POST", "/api/login", { email: A.email, password: "pass-A-123" });
  check("登入", r.status === 200 && r.data.user.uid === A.user.uid); await A.session();

  // NoSQL injection
  r = await anon.req("POST", "/api/login", { email: { $ne: "" }, password: { $ne: "" } });
  check("NoSQL injection（物件當 Email）被拒絕", r.status === 400, JSON.stringify(r.data));

  // CSRF
  r = await A.req("POST", "/api/posts", { type: "text", text: "no csrf" }, { noCsrf: true });
  check("沒有 CSRF token 的寫入被拒絕", r.status === 403);
  r = await A.req("POST", "/api/posts", { type: "text", text: "evil origin" }, { headers: { Origin: "https://evil.example" } });
  check("其他網站來源（Origin）的寫入被拒絕", r.status === 403);

  // 投稿：GPS 不存、地點只存縣市、判斷不出縣市要提示
  r = await A.req("POST", "/api/posts", { type: "image", text: "安平的夕陽", image: JPEG, meta: { place: "臺南市 · 安平觀夕平台", gps: { lat: 22.99, lng: 120.15 }, takenAt: "2026-12-01T17:20" } });
  check("A 投稿照片", r.status === 201, JSON.stringify(r.data)); const pA = r.data.id;
  r = await A.req("POST", "/api/posts", { type: "image", text: "detail", image: JPEG, meta: { place: "臺南市 · 安平觀夕平台", placeDetail: true } });
  check("勾選公開詳細地點的投稿", r.status === 201); const pA2 = r.data.id;
  r = await A.req("POST", "/api/posts", { type: "image", text: "no city", image: JPEG, meta: { place: "安平觀夕平台" } });
  check("看不出縣市又沒勾選 → 提示補上縣市", r.status === 400 && /縣市/.test(r.data.error), JSON.stringify(r.data));
  r = await B.req("POST", "/api/posts", { type: "text", text: "B 的一段話" });
  check("B 投稿文字", r.status === 201); const pB = r.data.id;
  r = await A.req("POST", "/api/posts", { type: "text", text: "x".repeat(121) });
  check("超過 120 字被拒絕", r.status === 400);
  r = await A.req("POST", "/api/posts", { type: "image", text: "", image: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" });
  check("SVG 等其他格式圖片被拒絕", r.status === 400);
  r = await A.req("POST", "/api/posts", { type: "image", text: "", image: "data:image/jpeg;base64," + Buffer.from("not really a jpeg").toString("base64") });
  check("副檔名是 JPEG 但內容不是 → 拒絕", r.status === 400);
  r = await A.req("POST", "/api/posts", { type: "image", image: "data:image/jpeg;base64," + Buffer.alloc(1100 * 1024, 0xff).toString("base64") });
  check("超過大小的圖片被拒絕", r.status === 413 || r.status === 400, r.status);
  r = await anon.req("POST", "/api/posts", { type: "text", text: "anon" });
  check("未登入不能投稿", r.status === 401);

  // 公開 API：沒有作者資料、沒有 GPS
  r = await anon.req("GET", "/api/posts");
  const raw = r.raw;
  const leaks = [A.user.uid, B.user.uid, A.email, B.email, "測試A", "測試B", "ownerId", "gps", "22.99", "fromId"].filter(x => raw.includes(x));
  check("公開投稿清單不含作者 id / 暱稱 / Email / GPS", leaks.length === 0, "含有：" + leaks.join(", "));
  const postA = r.data.find(p => p.id === pA);
  check("沒勾選時地點只存縣市", postA && postA.meta.place === "臺南市", postA && postA.meta.place);
  check("勾選時保留完整地點", (r.data.find(p => p.id === pA2) || {}).meta.place === "臺南市 · 安平觀夕平台");
  check("圖片以獨立網址提供（清單裡沒有 base64）", postA && /^\/api\/images\/[a-f0-9]{24}$/.test(postA.image) && !raw.includes("base64"));
  check("未登入者看到的 mine 都是 false", r.data.every(p => p.mine === false));
  r = await A.req("GET", "/api/posts");
  check("只對本人標示 mine", r.data.find(p => p.id === pA).mine === true && r.data.find(p => p.id === pB).mine === false);
  const img = await anon.req("GET", postA.image);
  check("公開圖片可以讀取", img.status === 200 && /image\/jpeg/.test(img.headers.get("content-type")));

  // 權限：A 不能修改 / 刪除 B 的投稿
  r = await A.req("PATCH", "/api/posts/" + pB, { text: "A 改了 B" });
  check("A 不能編輯 B 的投稿", r.status === 403);
  r = await A.req("DELETE", "/api/posts/" + pB);
  check("A 不能刪除 B 的投稿", r.status === 403);
  r = await B.req("PATCH", "/api/posts/" + pB, { text: "B 自己改" });
  check("B 可以編輯自己的投稿", r.status === 200);
  r = await anon.req("GET", "/api/posts");
  check("編輯後內容更新並標示已編輯", r.data.find(p => p.id === pB).text === "B 自己改" && r.data.find(p => p.id === pB).edited === true);

  // 交流留言：匿名代號、作者標記
  await A.req("POST", "/api/comments", { postId: pA, text: "作者說明", tag: "光線" });
  await B.req("POST", "/api/comments", { postId: pA, text: "B 第一則", tag: "構圖" });
  await B.req("POST", "/api/comments", { postId: pA, text: "B 第二則", tag: "提問" });
  await C.req("POST", "/api/comments", { postId: pA, text: "C 的留言", tag: "共鳴" });
  await B.req("POST", "/api/comments", { postId: pA2, text: "B 在另一張", tag: "共鳴" });
  r = await anon.req("GET", "/api/comments");
  const cs = r.data;
  const onA = cs.filter(c => c.postId === pA);
  const cLeak = [A.user.uid, B.user.uid, C.user.uid, "測試A", "測試B", "ownerId"].filter(x => r.raw.includes(x));
  check("交流留言回應不含作者資料", cLeak.length === 0, cLeak.join(","));
  check("作者標記由伺服器判斷", onA.find(c => c.text === "作者說明").isAuthor === true && onA.filter(c => c.isAuthor).length === 1);
  const b1 = onA.find(c => c.text === "B 第一則").alias, b2 = onA.find(c => c.text === "B 第二則").alias, c1 = onA.find(c => c.text === "C 的留言").alias;
  check("同一人在同一則投稿代號相同、不同人不同", b1 === b2 && b1 !== c1);
  check("同一人換一則投稿代號不同", cs.find(c => c.text === "B 在另一張").alias !== b1);
  r = await anon.req("POST", "/api/comments", { postId: pA, text: "x" });
  check("未登入不能留言", r.status === 401);
  r = await A.req("POST", "/api/comments", { postId: pA, text: "y".repeat(201) });
  check("留言超過 200 字被拒絕", r.status === 400);
  const cId = onA.find(c => c.text === "C 的留言").id;
  r = await A.req("DELETE", "/api/comments/" + cId);
  check("A 不能刪除 C 的留言", r.status === 403);

  // 私訊
  r = await A.req("POST", "/api/messages", { to: B.user.uid, type: "image", text: "給 B 的照片", image: JPEG, author: "冒名的人", toName: "假名" });
  check("A 寄私訊給 B", r.status === 201, JSON.stringify(r.data)); const mAB = r.data.id;
  r = await B.req("GET", "/api/messages");
  const mInB = r.data.find(m => m.id === mAB);
  check("B 收得到 A 的私訊", !!mInB);
  check("寄件人名稱由伺服器決定（不接受前端傳的名稱）", mInB && mInB.author === "測試A" && mInB.toName === "測試B");
  r = await C.req("GET", "/api/messages");
  check("C 讀不到 A 和 B 的私訊", !r.raw.includes(mAB) && !r.raw.includes("給 B 的照片"));
  const mImg = mInB.image;
  check("B 可以看私訊圖片", (await B.req("GET", mImg)).status === 200);
  check("C 看不到私訊圖片", (await C.req("GET", mImg)).status === 404);
  check("未登入看不到私訊圖片", (await anon.req("GET", mImg)).status === 404);
  r = await C.req("POST", "/api/messages/" + mAB + "/read", {});
  check("C 不能把別人的私訊標成已讀", r.status === 404);
  r = await A.req("POST", "/api/messages/" + mAB + "/read", {});
  check("寄件人不能標成已讀（只有收件人）", r.status === 404);
  r = await B.req("POST", "/api/messages/" + mAB + "/read", {});
  check("B 標成已讀", r.status === 200);
  r = await A.req("GET", "/api/messages");
  check("A 看得到已讀", r.data.find(m => m.id === mAB).read === true);
  r = await C.req("DELETE", "/api/messages/" + mAB);
  check("C 不能刪除別人的私訊", r.status === 404);
  r = await A.req("POST", "/api/messages", { to: A.user.uid, type: "text", text: "自己" });
  check("不能寄給自己", r.status === 400);

  // 目錄與紀錄
  r = await A.req("GET", "/api/directory");
  check("私訊名單不含自己", !r.data.some(u => u.uid === A.user.uid) && r.data.some(u => u.uid === B.user.uid));
  check("未登入不能讀私訊名單", (await anon.req("GET", "/api/directory")).status === 401);
  r = await A.req("GET", "/api/logs");
  check("我的紀錄只有本人", r.status === 200 && r.data.length > 0 && (await anon.req("GET", "/api/logs")).status === 401);

  // 刪除
  r = await A.req("DELETE", "/api/posts/" + pA);
  check("A 刪除自己的投稿", r.status === 200);
  r = await anon.req("GET", "/api/comments");
  check("刪除投稿時一併刪除底下的交流留言", !r.data.some(c => c.postId === pA));
  check("刪除後圖片也移除", (await anon.req("GET", postA.image)).status === 404);

  // 安全標頭
  const h = (await anon.req("GET", "/")).headers;
  const csp = h.get("content-security-policy") || "";
  check("CSP 含 frame-ancestors 'none'，沒有 unsafe-eval / unsafe-inline", csp.includes("frame-ancestors 'none'") && !/unsafe-(eval|inline)/.test(csp));
  check("X-Frame-Options / X-Content-Type-Options / Referrer-Policy", h.get("x-frame-options") === "DENY" && h.get("x-content-type-options") === "nosniff" && !!h.get("referrer-policy"));
  check("沒有 X-Powered-By", !h.get("x-powered-by"));
  for (const p of ["/server/app.js", "/package.json", "/.env", "/server/index.js", "/../package.json"]) check("讀不到 " + p, (await anon.req("GET", p)).status === 404);

  // 次數限制：同一個帳號連續登入失敗
  let limited = false;
  for (let i = 0; i < 10; i++) { const x = await C.req("POST", "/api/login", { email: C.email, password: "wrong-" + i }); if (x.status === 429) { limited = true; break; } }
  check("連續登入失敗會被限制（429）", limited);

  const failed = results.filter(x => !x.ok).length;
  console.log(`\n${results.length - failed} / ${results.length} 通過`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
