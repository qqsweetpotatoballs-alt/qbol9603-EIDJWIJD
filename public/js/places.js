/*
 * 第三頁：同地時光 —— 同一個地點、不同時間的照片放在一起比較
 *  - 依「地點名稱」或「GPS 距離 800 公尺內」自動分組（AI 填寫的地點也會被分進來）
 *  - 時間軸：照拍攝時間排列；點兩張就能用滑桿左右對照
 *  - AI 時光共鳴：讓 AI 寫一段不同時間的風景差別，邀請下一位來拍
 */
window.TC = window.TC || {};

(function () {
  const P = TC.places = {};
  const $ = s => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const norm = s => (s || "").replace(/[\s·・,，\-]|附近|一帶/g, "").toLowerCase();
  function km(a, b) {
    const R = 6371, r = x => x * Math.PI / 180;
    const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /** 把有地點的照片分組；回傳 [{key, name, gps, posts:[...]}]，照片多的排前面 */
  P.groups = function (posts) {
    const groups = [];
    (posts || []).forEach(p => {
      const m = p.meta;
      if (p.type !== "image" || !m || !(m.place || m.gps)) return;
      const n = norm(m.place);
      let g = groups.find(g => (n && g.norms.has(n)) || (m.gps && g.gps && km(m.gps, g.gps) < 0.8));
      if (!g) { g = { key: "", name: m.place || `${m.gps.lat.toFixed(3)}, ${m.gps.lng.toFixed(3)}`, gps: m.gps || null, norms: new Set(), posts: [] }; groups.push(g); }
      if (n) g.norms.add(n);
      if (!g.gps && m.gps) g.gps = m.gps;
      g.posts.push(p);
    });
    groups.forEach(g => {
      g.posts.sort((a, b) => when(a) - when(b));
      // 顯示名稱：用最多人用的那個（同票取最早的）
      const cnt = {};
      g.posts.forEach(p => { if (p.meta.place) cnt[p.meta.place] = (cnt[p.meta.place] || 0) + 1; });
      const best = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0];
      if (best) g.name = best;
      g.key = "pl_" + ([...g.norms][0] || g.name);
    });
    return groups.sort((a, b) => b.posts.length - a.posts.length || when(b.posts[b.posts.length - 1]) - when(a.posts[a.posts.length - 1]));
  };
  function when(p) {
    const t = p && p.meta && p.meta.takenAt;
    const v = t ? Date.parse(t.length === 10 ? t + "T12:00" : t) : NaN;
    return isFinite(v) ? v : (p ? p.createdAt : 0);
  }
  function fmt(p) {
    const t = p.meta && p.meta.takenAt;
    if (!t) return (TC.L || ((e, z) => z))("Date unknown", "時間未知");
    const d = new Date(t.length === 10 ? t + "T12:00" : t);
    if (TC.lang === "en") {
      const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()];
      return `${M} ${d.getDate()}, ${d.getFullYear()}` + (t.length > 10 ? " · " + t.slice(11, 16) : "");
    }
    const wd = "日一二三四五六"[d.getDay()];
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}（${wd}）` + (t.length > 10 ? " " + t.slice(11, 16) : "");
  }
  P.fmtTime = fmt;
  P.season = p => season(p);
  const season = p => {
    const t = p.meta && p.meta.takenAt; if (!t) return "";
    const m = +t.slice(5, 7);
    return m >= 3 && m <= 5 ? "春" : m >= 6 && m <= 8 ? "夏" : m >= 9 && m <= 11 ? "秋" : "冬";
  };

  /** GPS 附近 800 公尺內已經有人標過的地點名稱（讓大家用同一個名字，時光對照才接得起來） */
  P.near = function (gps, posts) {
    if (!gps) return "";
    const g = P.groups(posts).filter(g => g.gps).map(g => ({ g, d: km(gps, g.gps) })).filter(x => x.d < 0.8).sort((a, b) => a.d - b.d)[0];
    return g ? g.g.name : "";
  };

  /** 找出和這則投稿同地點的其他照片 */
  P.siblings = function (post, posts) {
    const g = P.groups(posts).find(g => g.posts.some(x => x.id === post.id));
    return g ? { group: g, others: g.posts.filter(x => x.id !== post.id) } : null;
  };

  /* ---------- 畫面 ---------- */
  let all = [], groups = [], curKey = "", a = null, b = null, sig = "", aiCtrl = null;

  function drawList() {
    const box = $("#placeList");
    box.textContent = "";
    if (!groups.length) { box.appendChild(el("p", "pl-empty", "還沒有標記地點的照片。投稿時按「AI 一鍵填寫」，地點就會自動整理到這裡。")); return; }
    groups.forEach(g => {
      const btn = el("button", "pl-item" + (g.key === curKey ? " on" : ""));
      btn.type = "button";
      const th = el("div", "pl-thumbs");
      g.posts.slice(-3).forEach(p => { const i = el("img"); i.src = p.image; i.alt = ""; i.loading = "lazy"; TC.img.markPixel(i); th.appendChild(i); });
      const info = el("div", "pl-info");
      info.appendChild(el("b", "", g.name));
      const ys = g.posts.map(p => (p.meta.takenAt || "").slice(0, 4)).filter(Boolean);
      const span = ys.length ? (Math.min(...ys) === Math.max(...ys) ? ys[0] : `${Math.min(...ys)}–${Math.max(...ys)}`) : "";
      info.appendChild(el("span", "", g.posts.length > 1 ? `${g.posts.length} 張${span ? " · " + span : ""}` : `1 張${span ? " · " + span : ""} · 等你補上另一個時間`));
      btn.append(th, info);
      btn.addEventListener("click", () => select(g.key));
      box.appendChild(btn);
    });
  }

  function select(key, keepPair) {
    curKey = key;
    const g = groups.find(x => x.key === key);
    if (!g) return;
    if (!keepPair || !a || !g.posts.includes(a)) a = g.posts[0];
    if (!keepPair || !b || !g.posts.includes(b)) b = g.posts[g.posts.length - 1] || a;
    if (a === b && g.posts.length > 1) b = g.posts[1];
    drawList();
    drawViewer(g);
  }

  function drawViewer(g) {
    const v = $("#placeView");
    v.textContent = "";
    if (!g) return;
    const head = el("div", "pv-head");
    const ttl = el("div");
    ttl.appendChild(el("p", "kicker", "LOCATION // " + (g.gps ? `${g.gps.lat.toFixed(3)}°N ${g.gps.lng.toFixed(3)}°E` : "NAME MATCH")));
    ttl.appendChild(el("h3", "", g.name));
    head.appendChild(ttl);
    const join = el("button", "btn", "我也在這裡拍過 ＋"); join.type = "button";
    join.addEventListener("click", () => TC.ui.startPostAt(g.name, g.gps));
    head.appendChild(join);
    v.appendChild(head);

    // 對照滑桿
    const cmp = el("div", "cmp");
    const imgB = el("img", "cmp-b"); imgB.src = b.image; imgB.alt = "後面的照片：" + fmt(b);
    const clip = el("div", "cmp-a");
    const imgA = el("img"); imgA.src = a.image; imgA.alt = "前面的照片：" + fmt(a);
    clip.appendChild(imgA);
    [imgA, imgB].forEach(i => TC.img.markPixel(i));
    const line = el("div", "cmp-line");
    const range = el("input"); range.type = "range"; range.min = 0; range.max = 100; range.value = 50;
    range.setAttribute("aria-label", "左右拖曳對照兩個時間");
    const lab = (p, side) => { const t = el("div", "cmp-tag " + side); t.appendChild(el("b", "", fmt(p))); t.appendChild(el("span", "", [p.meta.timeOfDay, season(p) && season(p) + "天", TC.anon.post(p)].filter(Boolean).join(" · "))); return t; };
    cmp.append(imgB, clip, line, range, lab(a, "l"), lab(b, "r"));
    const set = x => { clip.style.clipPath = `inset(0 ${100 - x}% 0 0)`; line.style.left = x + "%"; };
    range.addEventListener("input", () => set(+range.value));
    set(50);
    v.appendChild(cmp);
    if (!reduce && window.gsap) {
      const o = { x: 50 };
      gsap.fromTo(o, { x: 18 }, { x: 50, duration: 1.1, ease: "steps(14)", onUpdate: () => { set(o.x); range.value = o.x; } });
    }

    // 時間軸
    v.appendChild(el("p", "pv-hint", "時間軸：點一下設為左邊（A），再點一下設為右邊（B）"));
    const tl = el("div", "timeline");
    let pickNext = "a";
    g.posts.forEach(p => {
      const it = el("button", "tl-item" + (p === a ? " is-a" : "") + (p === b ? " is-b" : ""));
      it.type = "button";
      const i = el("img"); i.src = p.image; i.alt = ""; TC.img.markPixel(i);
      it.appendChild(i);
      it.appendChild(el("b", "", fmt(p).replace(/（.）/, "")));
      it.appendChild(el("span", "", [p.meta.timeOfDay, TC.anon.post(p)].filter(Boolean).join(" · ")));
      if (p === a) it.appendChild(el("i", "badge", "A"));
      if (p === b) it.appendChild(el("i", "badge b", "B"));
      it.addEventListener("click", () => {
        if (pickNext === "a") { a = p; pickNext = "b"; } else { b = p; pickNext = "a"; }
        drawViewer(g);
      });
      it.addEventListener("dblclick", () => TC.ui.openPost(p));
      tl.appendChild(it);
    });
    v.appendChild(tl);

    // 規格 / 構圖 / 手法對照
    const tbl = el("div", "diff");
    const row = (k, fa, fb) => {
      const va = fa(a) || "—", vb = fb(b) || "—";
      const r = el("div", "diff-row" + (va !== vb ? " differ" : ""));
      r.append(el("span", "k", k), el("span", "va", va), el("span", "vb", vb));
      tbl.appendChild(r);
    };
    const head2 = el("div", "diff-row head"); head2.append(el("span", "k", ""), el("span", "va", "A"), el("span", "vb", "B")); tbl.appendChild(head2);
    const sp = p => p.meta.spec || {};
    row("拍攝時間", fmt, fmt);
    row("時段 / 季節", p => [p.meta.timeOfDay, season(p) && season(p) + "天"].filter(Boolean).join(" · "), p => [p.meta.timeOfDay, season(p) && season(p) + "天"].filter(Boolean).join(" · "));
    row("器材", p => sp(p).camera, p => sp(p).camera);
    row("參數", p => [sp(p).focal, sp(p).aperture, sp(p).shutter, sp(p).iso].filter(Boolean).join(" · "), p => [sp(p).focal, sp(p).aperture, sp(p).shutter, sp(p).iso].filter(Boolean).join(" · "));
    row("拍攝角度", p => p.meta.angle, p => p.meta.angle);
    row("構圖", p => (p.meta.composition || []).join("、"), p => (p.meta.composition || []).join("、"));
    row("拍攝手法", p => (p.meta.techniques || []).join("、"), p => (p.meta.techniques || []).join("、"));
    v.appendChild(tbl);

    // AI 時光共鳴
    const res = el("div", "resonance");
    const rb = el("button", "btn ai", "✦ AI 時光共鳴"); rb.type = "button";
    const out = el("p", "res-text", "讓 AI 比較不同時間的風景，寫一段給來過這裡的人。");
    res.append(rb, out);
    rb.addEventListener("click", async () => {
      if (aiCtrl) aiCtrl.abort();
      aiCtrl = new AbortController();
      rb.disabled = true; out.textContent = "AI 正在翻閱這個地點的時光紀錄…"; out.classList.add("loading");
      try {
        const r = await TC.ai.resonance(g.name, g.posts, { signal: aiCtrl.signal, onText: x => { if (x && x.text && x.text !== "Thinking...") { out.classList.remove("loading"); out.textContent = x.text; } } });
        out.classList.remove("loading");
        out.textContent = r.text + (r.offline ? "（離線推測）" : "");
      } catch (e) {
        out.classList.remove("loading");
        if (!(e && e.name === "AbortError")) out.textContent = e && e.code === "rate_limited" ? "AI 使用次數暫時用完了，等一下再試。" : "AI 暫時無法使用。";
      } finally { rb.disabled = false; }
    });
    v.appendChild(res);
  }

  P.render = function (posts) {
    all = posts || [];
    groups = P.groups(all);
    const s = groups.map(g => g.key + ":" + g.posts.map(p => p.id + p.updatedAt).join(",")).join("|");
    $("#placeCount").textContent = groups.length;
    if (s === sig) return;
    sig = s;
    if (!groups.some(g => g.key === curKey)) curKey = groups[0] ? groups[0].key : "";
    drawList();
    const g = groups.find(x => x.key === curKey);
    if (g) select(curKey, true); else $("#placeView").textContent = "";
  };

  /** 從其他地方跳過來：打開某個地點，並把指定的照片設為 A */
  P.open = function (post) {
    const g = groups.find(g => g.posts.some(x => x.id === post.id));
    if (!g) return;
    a = post;
    b = g.posts.find(x => x !== post) || post;
    curKey = g.key;
    drawList(); drawViewer(g);
    document.getElementById("places").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  };

  P.init = function () {
    if (window.gsap && window.ScrollTrigger && !reduce) {
      gsap.from("#places .board-head > *", {
        y: 40, autoAlpha: 0, duration: 0.6, ease: "steps(6)", stagger: 0.12,
        scrollTrigger: { trigger: "#places", start: "top 75%" }
      });
    }
  };
})();
