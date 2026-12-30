/*
 * 第四頁：留言板
 *  - 所有投稿以卡片「平放」排成網格，可以正常閱讀完整內容
 *  - 篩選（全部 / 圖片 / 留言 / 我的）、搜尋、排序、分頁載入
 *  - 即時資料進來時，新卡片會閃一下；捲到畫面內時以 GSAP ScrollTrigger.batch 逐張進場
 */
window.TC = window.TC || {};

(function () {
  const B = TC.board = {};
  const $ = s => document.querySelector(s);
  const PAGE = 24;
  let posts = [], filter = "all", query = "", newestFirst = true, limit = PAGE;
  let messages = [];          // 私訊（給我的 / 我寄出的）
  let seen = null;            // 已經顯示過的投稿（判斷哪些是新的）
  const freshUntil = {};      // 新投稿要閃爍到什麼時候
  let lastSig = "";           // 畫面內容沒變就不重畫
  const animated = new Set(); // 已經播過進場動畫的卡片
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function ago(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 45) return "剛剛";
    if (s < 3600) return Math.round(s / 60) + " 分鐘前";
    if (s < 86400) return Math.round(s / 3600) + " 小時前";
    if (s < 86400 * 7) return Math.round(s / 86400) + " 天前";
    const d = new Date(ms);
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }

  // 搜尋範圍：留言、暱稱，加上照片資訊（地點、構圖、手法、類別、器材）
  function haystack(p) {
    const m = p.meta || {};
    const sp = m.spec || {};
    return [p.text, TC.tr(p.text), m.place, TC.tr(m.place), m.angle, m.timeOfDay, sp.camera].concat(m.composition || [], m.techniques || [], m.category || [])
      .filter(Boolean).join(" ").toLowerCase();
  }
  function visible() {
    const me = TC.data.user;
    const q = query.trim().toLowerCase();
    let src = filter === "inbox" ? messages.map(m => Object.assign({ private: true }, m)) : posts;
    let list = src.filter(p => {
      if (filter === "image" && p.type !== "image") return false;
      if (filter === "text" && p.type !== "text") return false;
      if (filter === "mine" && !(me && p.mine)) return false;
      if (q && !haystack(p).includes(q)) return false;
      return true;
    });
    list = list.slice().sort((a, b) => newestFirst ? b.createdAt - a.createdAt : a.createdAt - b.createdAt);
    return list;
  }

  function makeCard(p, fresh) {
    const me = TC.data.user;
    const mine = !!(me && p.mine);
    const card = el("article", "card " + (p.type === "image" ? "photo" : "note") + (mine && !p.private ? " mine" : "") + (p.private ? " dm" + (p.to === (me && me.uid) && !p.read ? " unread" : "") : "") + (fresh ? " fresh" : ""));
    card.dataset.id = p.id;

    const open = el("button", "card-open");
    open.type = "button";
    open.setAttribute("aria-label", `打開${TC.anon.post(p)}的${p.type === "image" ? "圖片" : "留言"}`);
    if (p.type === "image") {
      const m = el("div", "card-media");
      const img = el("img");
      img.src = p.image; img.alt = p.text || "匿名投稿的圖片"; img.loading = "lazy"; img.decoding = "async";
      TC.img.markPixel(img);
      m.appendChild(img);
      open.appendChild(m);
      if (p.text) open.appendChild(el("p", "card-text", p.text));
      if (p.meta) {
        const info = el("div", "card-info");
        if (p.meta.place) info.appendChild(el("span", "pl", p.meta.place.split(/[·・]/).pop().trim()));
        [].concat(p.meta.techniques || [], p.meta.composition || []).slice(0, 2).forEach(t => info.appendChild(el("span", "", "#" + t)));
        if (info.childNodes.length) open.appendChild(info);
      }
    } else {
      open.appendChild(el("p", "card-text", p.text));
    }
    const meta = el("div", "card-meta");
    if (p.private) {
      const incoming = me && p.to === me.uid;
      meta.appendChild(el("span", "av", (incoming ? p.author : p.toName || "?").slice(0, 1)));
      meta.appendChild(el("span", "au", incoming ? "來自 " + p.author : "寄給 " + p.toName));
    } else {
      meta.appendChild(el("span", "av", TC.anon.initial(p)));
      meta.appendChild(el("span", "au", TC.anon.post(p)));
    }
    const t = el("time", "", ago(p.createdAt));
    t.dateTime = new Date(p.createdAt).toISOString();
    meta.appendChild(t);
    open.appendChild(meta);
    open.addEventListener("click", () => TC.ui.openPost(p));
    card.appendChild(open);

    const tags = el("div", "card-tags");
    if (p.private) tags.appendChild(el("span", "tag m", p.to === (me && me.uid) ? (p.read ? "私訊" : "新私訊") : "已寄出"));
    if (p.meta && p.meta.ai) tags.appendChild(el("span", "tag", "✦ AI 填寫"));
    if (p.edited) tags.appendChild(el("span", "tag", "已編輯"));
    if (p.seed) tags.appendChild(el("span", "tag", "示範內容"));
    if (mine) tags.appendChild(el("span", "tag m", "我的投稿"));
    card.appendChild(tags);
    if (tags.childNodes.length) tags.style.paddingBottom = "12px";

    if (mine && !p.private) {
      const acts = el("div", "card-acts");
      const e = el("button", "btn sm", "編輯"); e.type = "button";
      const d = el("button", "btn ghost sm", "刪除"); d.type = "button";
      e.addEventListener("click", () => TC.ui.openPost(p, "edit"));
      d.addEventListener("click", () => TC.ui.openPost(p, "delete"));
      acts.append(e, d);
      card.appendChild(acts);
    }
    return card;
  }

  function stats() {
    const box = $("#boardStats");
    const day = Date.now() - 86400000;
    const n = [
      [posts.length, "全部投稿"],
      [posts.filter(p => p.type === "image").length, "圖片"],
      [posts.filter(p => p.type === "text").length, "留言"],
      [posts.filter(p => p.createdAt > day).length, "24 小時內"]
    ];
    box.textContent = "";
    n.forEach(([v, l]) => {
      const s = el("div", "stat");
      s.appendChild(el("b", "", String(v)));
      s.appendChild(el("span", "", l));
      box.appendChild(s);
    });
  }

  function draw(force) {
    const list = visible();
    const shown = list.slice(0, limit);
    const me = TC.data.user ? TC.data.user.uid : "";
    const sig = [filter, query, newestFirst, limit, me, list.length].join("|") + "|" + shown.map(p => p.id + ":" + (p.updatedAt || p.createdAt) + (p.read ? "r" : "") + (p.mine ? "m" : "")).join(",");
    if (!force && sig === lastSig) return;
    lastSig = sig;
    const wrap = $("#cards");
    wrap.textContent = "";
    wrap.className = "cards m-" + ({ all: "board", image: "gallery", text: "notes", mine: "board", inbox: "inbox" }[filter] || "board");
    const fresh = [];
    shown.forEach(p => {
      if (seen && !seen.has(p.id)) freshUntil[p.id] = Date.now() + 1600;
      const c = makeCard(p, (freshUntil[p.id] || 0) > Date.now());
      wrap.appendChild(c);
      if (!animated.has(p.id)) fresh.push(c);
    });
    const empty = $("#boardEmpty");
    empty.hidden = shown.length > 0;
    if (!shown.length) {
      empty.textContent = filter === "inbox" ? "還沒有人寄私訊給你。也可以在投稿時選「指定給某人」。" : filter === "mine" ? (TC.data.user ? "你還沒有投稿，回到上一頁投第一則吧！" : "登入後才看得到「我的」投稿。")
        : query ? `找不到包含「${query}」的投稿。` : "這裡還沒有投稿，回到上一頁投第一則吧！";
    }
    $("#boardMore").hidden = list.length <= limit;
    $("#boardMore").textContent = `載入更多（還有 ${Math.max(0, list.length - limit)} 則）`;
    reveal(fresh);
  }

  function reveal(cards) {
    cards.forEach(c => animated.add(c.dataset.id));
    if (!cards.length || reduce || !window.gsap || !window.ScrollTrigger) return;
    gsap.set(cards, { autoAlpha: 0, y: 40 });
    ScrollTrigger.batch(cards, {
      start: "top 95%",
      once: true,
      onEnter: batch => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.5, ease: "steps(6)", stagger: 0.06, overwrite: true })
    });
    ScrollTrigger.refresh();
  }

  B.render = function (list) {
    posts = list || [];
    stats();
    draw();
    seen = new Set(posts.map(p => p.id));
  };
  B.refresh = function () { draw(); };
  /** 私訊進來：更新「給我的」頁籤與未讀數 */
  B.setMessages = function (list) {
    messages = list || [];
    const me = TC.data.user;
    const tab = $("#inboxTab");
    tab.hidden = !me;
    const n = me ? messages.filter(m => m.to === me.uid && !m.read).length : 0;
    $("#inboxCount").textContent = n; $("#inboxCount").hidden = !n;
    if (!me && filter === "inbox") { filter = "all"; document.querySelectorAll("#board [data-filter]").forEach(x => x.classList.toggle("on", x.dataset.filter === "all")); }
    if (filter === "inbox") draw(true);
  };
  B.showInbox = function () {
    const b = document.querySelector('#board [data-filter="inbox"]');
    if (b && !b.hidden) b.click();
    document.getElementById("board").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  };
  /** 從照片資訊的 #標籤 跳過來搜尋 */
  B.search = function (q) {
    const inp = $("#boardSearch");
    inp.value = q; query = q; filter = "all"; limit = PAGE;
    document.querySelectorAll("#board [data-filter]").forEach(x => x.classList.toggle("on", x.dataset.filter === "all"));
    draw();
    document.getElementById("board").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  };

  B.init = function () {
    document.querySelectorAll("#board [data-filter]").forEach(b => b.addEventListener("click", () => {
      filter = b.dataset.filter;
      document.querySelectorAll("#board [data-filter]").forEach(x => x.classList.toggle("on", x === b));
      limit = PAGE; draw();
    }));
    let t = 0;
    $("#boardSearch").addEventListener("input", e => {
      clearTimeout(t);
      t = setTimeout(() => { query = e.target.value; limit = PAGE; draw(); }, 160);
    });
    $("#boardSort").addEventListener("click", e => {
      newestFirst = !newestFirst;
      e.currentTarget.textContent = newestFirst ? "最新優先" : "最舊優先";
      draw();
    });
    $("#boardMore").addEventListener("click", () => { limit += PAGE; draw(); });

    // 標題進場
    if (window.gsap && window.ScrollTrigger && !reduce) {
      gsap.from("#board .board-head > *", {
        y: 40, autoAlpha: 0, duration: 0.6, ease: "steps(6)", stagger: 0.12,
        scrollTrigger: { trigger: "#board", start: "top 75%" }
      });
    }
  };
})();
