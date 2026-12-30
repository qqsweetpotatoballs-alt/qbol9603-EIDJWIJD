/*
 * 資料層：網頁和伺服器（/api）之間唯一的出入口
 *
 * 對外 API（TC.data）—— 其他檔案只透過這裡存取資料：
 *   init() → Promise                  連上伺服器並讀取資料；連不上會顯示錯誤（不會改用本機示範）
 *   mode                              'server'
 *   user                              目前登入者 {uid, name, email} 或 null
 *   on(event, cb)                     event: 'auth' | 'posts' | 'comments' | 'messages' | 'logs'，回傳取消函式
 *   register({name,email,password}) / login({email,password}) / logout()
 *   addPost({type,text,image,meta}) / updatePost(id,{text,image,meta}) / deletePost(id)
 *   addComment({postId,text,tag}) / deleteComment(id)           攝影交流留言
 *   sendMessage({to,type,text,image,meta}) / deleteMessage(id) / markRead(id)   私訊
 *   directory() → Promise<[{uid,name}]>                        可以寄私訊的對象
 *
 * 資料格式（由伺服器產生，公開資料不含任何作者資訊）：
 *   投稿     {id,type,text,image(圖片網址),meta,createdAt,updatedAt,edited,mine}
 *   交流留言 {id,postId,text,tag,createdAt,alias,isAuthor,mine}
 *   私訊     {id,uid,author,to,toName,type,text,image,meta,read,createdAt,mine}
 *
 * 即時更新：Server-Sent Events（/api/events）。伺服器只通知「哪一類資料變了」，這裡再重新讀取；
 *           斷線時瀏覽器會自動重連，連回來後整份資料重新讀一次。
 */
window.TC = window.TC || {};

(function () {
  const cfg = TC.config;

  /* ---------- 事件 ---------- */
  const listeners = { auth: new Set(), posts: new Set(), logs: new Set(), comments: new Set(), messages: new Set(), status: new Set() };
  const last = { auth: null, posts: null, logs: null, comments: null, messages: null, status: null };
  function emit(type, value) {
    last[type] = value;
    listeners[type].forEach(cb => { try { cb(value); } catch (e) { console.error(e); } });
  }
  function on(type, cb) {
    listeners[type].add(cb);
    if (last[type] !== null || type === "auth") cb(last[type]);
    return () => listeners[type].delete(cb);
  }
  const fail = (msg, status) => { const e = new Error(msg); e.userMessage = msg; e.status = status; return e; };

  /* ---------- 送出前先在網頁上檢查（伺服器會再檢查一次，以伺服器為準） ---------- */
  const s = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const list = v => (Array.isArray(v) ? v : []).map(x => s(String(x), 16)).filter(Boolean).slice(0, 6);
  function cleanMeta(m) {
    if (!m || typeof m !== "object") return null;
    const spec = {};
    ["camera", "lens", "focal", "focal35", "aperture", "shutter", "iso"].forEach(k => { const v = s(m.spec && m.spec[k], 40); if (v) spec[k] = v; });
    const place = s(m.place, 40);
    // 地點隱私：沒勾「公開詳細地點」又看不出縣市 → 請使用者補上，不直接存原文
    if (place && !m.placeDetail && !TC.placeCity(place)) {
      throw fail(TC.L ? TC.L("Please add the city or county to the place (e.g. “Tainan · Anping”), or tick “Show the exact place”.",
        "看不出這個地點在哪個縣市。請在地點前面加上縣市（例如「臺南市 · 安平」），或勾選「公開詳細地點」。")
        : "看不出這個地點在哪個縣市。請在地點前面加上縣市，或勾選「公開詳細地點」。");
    }
    const out = {
      takenAt: /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(m.takenAt || "") ? m.takenAt : "",
      timeOfDay: s(m.timeOfDay, 8), place, placeDetail: !!m.placeDetail, angle: s(m.angle, 40),
      composition: list(m.composition), techniques: list(m.techniques), category: list(m.category),
      spec, ai: !!m.ai, sources: {}
    };
    // GPS 座標不送出（只在瀏覽器裡暫時拿來幫 AI 判斷地點）
    if (m.sources && typeof m.sources === "object") Object.keys(m.sources).slice(0, 12).forEach(k => { out.sources[s(k, 16)] = s(m.sources[k], 8); });
    return out;
  }
  function validatePost({ type, text, image, meta }) {
    text = (text || "").trim();
    if (text.length > cfg.maxTextLength) throw fail(`留言最多 ${cfg.maxTextLength} 個字`);
    if (type === "image" && !image) throw fail("請先選一張圖片");
    if (type === "text" && !text) throw fail("請寫點什麼再投稿");
    return { type, text, image: type === "image" ? image : "", meta: type === "image" ? cleanMeta(meta) : null };
  }
  const TAGS = ["構圖", "光線", "手法", "器材", "後製", "提問", "共鳴"];

  /* ---------- 呼叫 /api ---------- */
  let csrf = "";
  async function api(method, path, body) {
    let res;
    try {
      res = await fetch("/api" + path, {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers: Object.assign({ Accept: "application/json" }, body !== undefined ? { "Content-Type": "application/json" } : {}, method !== "GET" ? { "X-CSRF-Token": csrf } : {}),
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw fail("無法連線到伺服器，請檢查網路後再試一次");
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      if (res.status === 401 && A.user) { A.user = null; emit("auth", null); }
      throw fail((data && data.error) || `伺服器回應錯誤（${res.status}）`, res.status);
    }
    return data;
  }

  /* ---------- 連線狀態提示（伺服器連不上時一定讓使用者知道） ---------- */
  let banner = null;
  function setStatus(state, text) {
    emit("status", state);
    if (!banner) {
      banner = document.createElement("div");
      banner.className = "srv-banner";
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");
      const t = document.createElement("span"); t.className = "srv-text";
      const b = document.createElement("button"); b.type = "button"; b.className = "srv-retry";
      b.textContent = TC.L ? TC.L("Retry", "重新連線") : "重新連線";
      b.addEventListener("click", () => location.reload());
      banner.append(t, b);
      document.body.appendChild(banner);
    }
    banner.querySelector(".srv-text").textContent = text || "";
    banner.dataset.state = state;
    banner.hidden = state === "online";
  }

  /* =====================================================================
   *  伺服器模式
   * ===================================================================== */
  const A = {
    mode: "server",
    user: null,
    es: null,
    retry: 0,
    timers: {},

    async init() {
      let s;
      try { s = await api("GET", "/session"); }
      catch (e) {
        setStatus("offline", TC.L ? TC.L("Can't reach the server. Please check your connection and try again.", "無法連線到伺服器，請確認網路後重新連線。") : "無法連線到伺服器");
        throw e;
      }
      csrf = s.csrf; A.user = s.user || null;
      emit("auth", A.user);
      await A.loadAll();
      A.connect();
      setStatus("online");
    },

    async loadAll() {
      await Promise.all([A.load("posts"), A.load("comments"), A.load("messages"), A.load("logs")]);
    },
    async load(type) {
      if ((type === "messages" || type === "logs") && !A.user) { emit(type, []); return; }
      try { emit(type, await api("GET", "/" + type)); }
      catch (e) { if (last[type] === null) emit(type, []); console.warn("讀取失敗：" + type, e.message); }
    },
    // 同一類資料短時間內變很多次時，只重新讀一次
    reload(type) {
      clearTimeout(A.timers[type]);
      A.timers[type] = setTimeout(() => A.load(type), 120);
    },

    /* 即時更新：EventSource 會自己重連；若被伺服器關閉，就自己再開一次 */
    connect() {
      if (A.es) { A.es.close(); A.es = null; }
      let es;
      try { es = new EventSource("/api/events"); } catch (e) { return; }
      A.es = es;
      let dropped = null;
      es.addEventListener("ready", () => {
        clearTimeout(dropped);
        if (A.retry > 0) A.loadAll();          // 斷線期間可能錯過更新 → 全部重新讀一次
        A.retry = 0;
        setStatus("online");
      });
      ["posts", "comments", "messages", "logs"].forEach(t => es.addEventListener(t, () => A.reload(t)));
      es.onerror = () => {
        A.retry++;
        clearTimeout(dropped);
        dropped = setTimeout(() => setStatus("reconnecting", TC.L ? TC.L("Connection lost — reconnecting…", "與伺服器的連線中斷，正在重新連線…") : "正在重新連線…"), 2500);
        if (es.readyState === EventSource.CLOSED) {
          const wait = Math.min(30000, 1000 * 2 ** Math.min(A.retry, 5));
          setTimeout(() => { if (A.es === es) A.connect(); }, wait);
        }
      };
    },

    async afterAuth(user) {
      A.user = user;
      try { const s = await api("GET", "/session"); csrf = s.csrf; } catch (e) {}
      emit("auth", A.user);
      A.connect();                              // 重新連線，讓伺服器知道現在是誰（私訊通知只送給本人）
      await A.loadAll();
    },

    async register(input) { const r = await api("POST", "/register", input); await A.afterAuth(r.user); },
    async login(input) { const r = await api("POST", "/login", input); await A.afterAuth(r.user); },
    async logout() { await api("POST", "/logout", {}); await A.afterAuth(null); },

    async addPost(input) {
      if (!A.user) throw fail("請先登入");
      const p = validatePost(input);
      const r = await api("POST", "/posts", p);
      A.load("posts");
      return { id: r.id };
    },
    async updatePost(id, patch) {
      if (!A.user) throw fail("請先登入");
      const cur = (last.posts || []).find(x => x.id === id);
      if (!cur) throw fail("找不到這則投稿，可能已被刪除");
      const next = validatePost({ type: cur.type, text: patch.text, image: patch.image || cur.image, meta: patch.meta !== undefined ? patch.meta : cur.meta });
      const body = { text: next.text };
      if (cur.type === "image") body.meta = next.meta;
      if (typeof patch.image === "string" && patch.image.startsWith("data:")) body.image = patch.image;   // 換了新圖片才上傳
      await api("PATCH", "/posts/" + encodeURIComponent(id), body);
      A.load("posts");
    },
    async deletePost(id) {
      if (!A.user) throw fail("請先登入");
      await api("DELETE", "/posts/" + encodeURIComponent(id));
      A.load("posts"); A.load("comments");
    },

    async addComment(input) {
      if (!A.user) throw fail("請先登入");
      const text = (input.text || "").trim();
      if (!text) throw fail("請寫點什麼");
      if (text.length > 200) throw fail("交流留言最多 200 個字");
      await api("POST", "/comments", { postId: input.postId, text, tag: TAGS.includes(input.tag) ? input.tag : "共鳴" });
      A.load("comments");
    },
    async deleteComment(id) {
      if (!A.user) throw fail("請先登入");
      await api("DELETE", "/comments/" + encodeURIComponent(id));
      A.load("comments");
    },

    async sendMessage(input) {
      if (!A.user) throw fail("請先登入");
      if (!input.to) throw fail("請選擇要寄給誰");
      if (input.to === A.user.uid) throw fail("不能寄給自己");
      const p = validatePost(input);
      // 寄件人名稱由伺服器從登入帳號取得，這裡不送名稱
      const r = await api("POST", "/messages", Object.assign({ to: input.to }, p));
      A.load("messages");
      return { id: r.id };
    },
    async deleteMessage(id) {
      if (!A.user) throw fail("請先登入");
      await api("DELETE", "/messages/" + encodeURIComponent(id));
      A.load("messages");
    },
    async markRead(id) {
      if (!A.user) return;
      try { await api("POST", "/messages/" + encodeURIComponent(id) + "/read", {}); A.load("messages"); } catch (e) {}
    },
    async directory() {
      if (!A.user) return [];
      try { return await api("GET", "/directory"); } catch (e) { return []; }
    }
  };

  /* =====================================================================
   *  對外介面（名稱和原本相同，其他檔案不用改）
   * ===================================================================== */
  TC.data = {
    get mode() { return A.mode; },
    get user() { return A.user; },
    fallbackReason: "",
    on,
    init: () => A.init(),
    register: x => A.register(x),
    login: x => A.login(x),
    logout: () => A.logout(),
    addPost: x => A.addPost(x),
    updatePost: (id, x) => A.updatePost(id, x),
    deletePost: id => A.deletePost(id),
    addComment: x => A.addComment(x),
    deleteComment: id => A.deleteComment(id),
    commentTags: TAGS,
    sendMessage: x => A.sendMessage(x),
    deleteMessage: id => A.deleteMessage(id),
    markRead: id => A.markRead(id),
    directory: () => A.directory(),
    simulateVisitor: () => Promise.resolve(),
    imageOptions() { return { maxSide: 1280, maxChars: 700000 }; }
  };
})();
