/*
 * PhotoShare 介面（功能與像素版相同，只換風格、排版與動畫）
 *  ① Home  ② Contribute / Sign in  ③ Echoes（同地時光）  ④ The Board
 *  + 左上帳號、右上語言切換、右下隱藏式選單、照片詳情、攝影交流（匿名）、私訊、我的紀錄
 */
(function () {
  const D = TC.data;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const L = (en, zh) => TC.L(en, zh);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const errText = e => (e && e.userMessage) || (e && e.message) || L("Something went wrong — please try again.", "發生錯誤，請稍後再試");

  /* =====================================================================
   *  語言
   * ===================================================================== */
  const I = {
    signinRegister: ["Sign in / Register", "登入 / 註冊"], signedIn: ["Signed in", "已登入"], myRecords: ["My records", "我的紀錄"],
    inbox: ["Inbox", "給我的訊息"], signOut: ["Sign out", "登出"], pixelStyle: ["Pixel style ↗", "像素風格 ↗"],
    heroKicker: ["An anonymous archive of shared moments", "一座匿名的、共享時光的攝影館"],
    heroLead: ["Post a photograph without a name. Let AI read its hour, its place and the way it was made — then meet the strangers who stood in the very same spot.",
      "不留名字地分享一張照片。讓 AI 讀出它的時間、地點與拍攝手法——再遇見那些曾站在同一個地方的陌生人。"],
    ctaShare: ["Share a photograph", "分享一張照片"], ctaEchoes: ["Explore Echoes", "前往回聲"], scroll: ["Scroll", "往下"],
    contribTitle: ["Contribute", "投稿"], contribSub: ["Every photograph is published anonymously. Only you can see it is yours.", "所有照片都以匿名發布，只有你自己知道哪些是你的。"],
    recently: ["Recently shared, anonymously", "最近的匿名投稿"], welcome: ["Welcome", "歡迎"], signIn: ["Sign in", "登入"],
    nickname: ["Nickname (private)", "暱稱（不公開）"], account: ["Account (email)", "帳號（Email）"], password: ["Password", "密碼"],
    createAccount: ["Create account", "建立帳號"], newPost: ["New contribution", "新的投稿"], photo: ["Photograph", "照片"], note: ["Note", "文字"],
    dropText: ["Drop a photograph here, or click to choose", "把照片拖到這裡，或點一下選擇"],
    aiHint: ["A little context for the AI (optional) — e.g. a sunset ride to Anping", "給 AI 一點背景（選填），例如：騎車去安平看夕陽"],
    aiFill: ["AI auto-fill", "AI 一鍵填寫"], fillManual: ["Fill in manually", "手動填寫"], caption: ["Caption", "照片說明"],
    captionPh: ["A line about this moment (optional)", "為這一刻寫一句話（選填）"], whoSees: ["Who can see it", "誰看得到"],
    visPublic: ["Public · anonymous", "公開（匿名）"], visPrivate: ["To someone", "指定給某人"], publish: ["Publish", "發布"],
    echoSub: ["One Place, Many Moments", "同一個地方，許多時刻"], echoSub2: ["photographs taken at the same spot, gathered by GPS and AI.", "AI 依 GPS 與地點，把同一處、不同時間的照片放在一起。"],
    boardTitle: ["The Board", "留言板"], boardSub: ["Every photograph, unsigned. Let them drift by, or browse them all.", "每一張都不署名。讓它們流過，或一張張慢慢看。"],
    mBulletin: ["Bulletin", "公告欄"], mPhotos: ["Photographs", "圖片"], mNotes: ["Notes", "留言"], mMine: ["Mine", "我的"],
    search: ["Search place, technique, words…", "搜尋地點、手法、文字…"], riverHint: ["Hover to pause · click to open", "滑鼠停留可暫停 · 點一下打開"],
    footLine: ["A final-term web project · Node.js / Express · MongoDB · Vue · GSAP", "期末網站企劃 · Node.js / Express · MongoDB · Vue · GSAP"],
    demoNote: ["Demo mode: data lives in this browser. Open two tabs to see live updates.", "示範模式：資料存在這個瀏覽器，開兩個分頁就能看到即時同步。"],
    simulate: ["Simulate another visitor", "模擬其他用戶投稿"], toPixel: ["Switch to the pixel-cyberpunk edition", "切換到像素賽博風格"],
    navHome: ["Home", "首頁"], navSubmit: ["Contribute · Sign in", "投稿 · 登入"], navBoard: ["The Board", "留言板"], menu: ["Menu", "選單"],
    analysing: ["Reading the photograph", "AI 正在讀這張照片"], bSky: ["Sky", "天空"], bSubject: ["Subject", "主體"], bHorizon: ["Horizon", "地平線"], cancel: ["Cancel", "取消"],
    fTime: ["Date & time", "日期時間"], fTod: ["Time of day", "時段"], fPlace: ["Place", "地點"], placeDetail: ["Show the exact place (otherwise only the city is shown; GPS is never stored)", "公開詳細地點（未勾選只顯示縣市；GPS 一律不儲存）"],
    fSpec: ["Specifications", "規格"], pCamera: ["Camera / phone", "相機 / 手機"], pFocal: ["Focal", "焦距"], pAperture: ["Aperture", "光圈"], pShutter: ["Shutter", "快門"],
    fAngle: ["Angle", "拍攝角度"], fComp: ["Composition", "攝影構圖"], fTech: ["Technique", "拍攝手法"], fCat: ["Category", "類別"],
    aiDisclaimer: ["AI suggestions only — everything stays editable. The photo is used to make these suggestions and nothing else.", "AI 的結果只是建議，送出前都可以修改；照片只用來產生這些建議，不會拿去訓練。"],
    redo: ["Re-analyse", "重新分析"], apply: ["Apply", "套用"], myWork: ["Your contributions", "你的投稿"], onlyYou: ["Only you can see that these are yours.", "只有你看得到這些是你投的。"],
    activity: ["Activity", "活動紀錄"], heroNote: ["Each grain drifting in the ink is a photograph. Hover to read it.", "墨水裡漂浮的每一顆小點，都是一張照片。把滑鼠移上去看看。"]
  };
  function applyLang() {
    const en = TC.lang === "en";
    document.documentElement.lang = en ? "en" : "zh-Hant";
    $$("[data-i18n]").forEach(e => { const v = I[e.dataset.i18n]; if (v) e.textContent = v[en ? 0 : 1]; });
    $$("[data-i18n-ph]").forEach(e => { const v = I[e.dataset.i18nPh]; if (v) e.placeholder = v[en ? 0 : 1]; });
    $$("[data-lang]").forEach(b => b.classList.toggle("on", b.dataset.lang === TC.lang));
    $$("#mfTod option").forEach(o => { if (o.value) o.textContent = en ? o.dataset.en : o.value; });
    const bar = $("#metaBar"); bar.dataset.scan = L("AI Analysis", "AI 分析"); bar.dataset.form = L("Photo details", "照片資訊");
    $("#authNote").textContent = L("Accounts are kept on this site's server; passwords are stored only as scrypt hashes.", "帳號存在本站伺服器，密碼只以 scrypt 雜湊保存。");
    setAuthMode(authMode);
    renderAll();
  }

  /* =====================================================================
   *  小工具
   * ===================================================================== */
  function ago(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 45) return L("just now", "剛剛");
    if (s < 3600) return L(Math.round(s / 60) + " min ago", Math.round(s / 60) + " 分鐘前");
    if (s < 86400) return L(Math.round(s / 3600) + " h ago", Math.round(s / 3600) + " 小時前");
    if (s < 86400 * 7) return L(Math.round(s / 86400) + " days ago", Math.round(s / 86400) + " 天前");
    const d = new Date(ms);
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }
  const placeOf = p => (p.meta && p.meta.place ? TC.tr(p.meta.place) : "");
  const whenOf = p => (p.meta && p.meta.takenAt ? TC.places.fmtTime(p) : ago(p.createdAt));
  function toast(msg, kind) {
    const t = el("div", "toast" + (kind ? " " + kind : ""), msg);
    $("#toasts").appendChild(t);
    setTimeout(() => { t.style.transition = "opacity .4s"; t.style.opacity = "0"; setTimeout(() => t.remove(), 400); }, 3400);
  }
  let lastFocus = null;
  function openModal(m) { lastFocus = document.activeElement; m.hidden = false; document.body.style.overflow = "hidden"; }
  function closeModal(m) {
    m.hidden = true;
    if (!$$(".modal").some(x => !x.hidden)) document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  document.addEventListener("click", e => {
    if (e.target.closest("[data-close]")) closeModal(e.target.closest(".modal"));
    else if (e.target.classList.contains("modal")) closeModal(e.target);
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    $$(".modal:not([hidden])").forEach(closeModal);
    $("#drawer").hidden = true;
    dockOpen(false);
    $("#acctPop").hidden = true;
  });
  /* =====================================================================
   *  換頁：每頁滿版，滑動時用「空間過場」切到下一頁（像鏡頭轉向另一個空間）
   * ===================================================================== */
  const SECS = ["home", "submit", "echoes", "board"];
  let cur = 0, moving = false, lastMove = 0;
  const secEl = i => document.getElementById(SECS[i]);
  // 三種過場：0↔1 鏡頭往下傾、1↔2 鏡頭橫移轉向、2↔3 穿過去（推近）
  const FX = [
    { out: "translate3d(0,-14%,-520px) rotateX(26deg)", in: "translate3d(0,26%,-360px) rotateX(-22deg)" },
    { out: "translate3d(-24%,0,-480px) rotateY(30deg)", in: "translate3d(30%,0,-480px) rotateY(-30deg)" },
    { out: "translate3d(0,0,260px) scale(1.18)", in: "translate3d(0,0,-700px) scale(.82)" }
  ];
  function enter(el) {
    el.classList.remove("entered");
    void el.offsetWidth;
    setTimeout(() => el.classList.add("entered"), 40);
    if (TC.psAnim) TC.psAnim.reveal(el);   // GSAP 進場（有載入 GSAP 才會用）
  }
  function setClearFor(i, instant) {
    const el = secEl(i);
    const z = el && el.querySelector(".clear-zone");
    TC.fluid.setClear(z && z.offsetParent !== null ? z : null, instant);
  }
  function goto(i, opts) {
    opts = opts || {};
    i = Math.max(0, Math.min(SECS.length - 1, i));
    if (i === cur && !opts.force) return;
    if (moving && !opts.force) return;
    const from = secEl(cur), to = secEl(i), dir = i > cur ? 1 : -1;
    const fx = FX[Math.min(cur, i)] || FX[0];
    TC.fluid.goTo(i, opts.instant);
    $(".top").classList.toggle("scrolled", i > 0);
    $$("#dockList a[data-go]").forEach(a => a.classList.toggle("on", a.dataset.go === SECS[i]));
    try { history.replaceState(null, "", "#" + SECS[i]); } catch (e) {}
    if (opts.instant || reduce || from === to) {
      SECS.forEach((_, k) => { const e = secEl(k); e.classList.toggle("active", k === i); e.classList.remove("moving"); e.style.transform = ""; e.style.opacity = ""; e.style.filter = ""; });
      cur = i; to.scrollTop = 0; enter(to); setTimeout(() => setClearFor(i, opts.instant), 60);
      return;
    }
    moving = true; lastMove = Date.now();
    // 有 GSAP → 用 GSAP timeline 做空間過場（js/ps-gsap.js）；沒有 → 下面原本的動畫
    if (TC.psAnim) {
      to.scrollTop = 0;
      to.classList.add("moving"); from.classList.add("moving");
      from.classList.remove("active");
      to.classList.remove("entered");
      setTimeout(() => to.classList.add("entered"), 520);
      TC.psAnim.transition(from, to, dir, Math.min(cur, i), () => {
        from.classList.remove("moving"); to.classList.remove("moving"); to.classList.add("active");
        cur = i; moving = false;
        setClearFor(i);
        TC.psAnim.refresh();
      });
      setTimeout(() => setClearFor(i), 690);
      return;
    }
    const outT = dir > 0 ? fx.out : fx.in, inT = dir > 0 ? fx.in : fx.out;
    to.scrollTop = 0;
    to.classList.add("moving"); from.classList.add("moving");
    from.classList.remove("active");
    const D = 1150, E = "cubic-bezier(.65,.02,.2,1)";
    from.animate([{ transform: "none", opacity: 1, filter: "blur(0)" }, { transform: outT, opacity: 0, filter: "blur(8px)" }], { duration: D, easing: E, fill: "forwards" });
    const a = to.animate([{ transform: inT, opacity: 0, filter: "blur(8px)" }, { transform: "none", opacity: 1, filter: "blur(0)" }], { duration: D, easing: E, fill: "forwards", delay: 120 });
    to.classList.remove("entered");
    setTimeout(() => to.classList.add("entered"), 520);
    a.onfinish = () => {
      from.getAnimations().forEach(x => x.cancel()); a.cancel();
      from.classList.remove("moving"); to.classList.remove("moving"); to.classList.add("active");
      cur = i; moving = false;
      setClearFor(i);
    };
    setTimeout(() => setClearFor(i), D * .6);
  }
  function go(id) { const i = typeof id === "number" ? id : SECS.indexOf(id); if (i >= 0) goto(i); }
  // 滾輪 / 觸控 / 鍵盤 → 換頁；在可以捲動的區塊裡（例如留言板格子），先讓它自己捲到底再換頁
  function canScroll(el, dy) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 2) {
        const st = getComputedStyle(n).overflowY;
        if (st === "auto" || st === "scroll") {
          if (dy > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 2) return true;
          if (dy < 0 && n.scrollTop > 2) return true;
        }
      }
      if (n.classList && n.classList.contains("stage")) break;
    }
    return false;
  }
  // 換一頁（給 GSAP Observer 用）：可以捲的區塊先捲，換頁中或剛換完不重複觸發
  function step(d, ev) {
    const t = ev && ev.target;
    if (t && t.closest && t.closest(".modal, .drawer, .dock-list, .acct-pop")) return;
    if (t && canScroll(t, d)) return;
    if (moving || Date.now() - lastMove < 1350) return;
    goto(cur + d);
  }
  function bindPager() {
    let acc = 0, accT = 0;
    const gsapPager = TC.psAnim && TC.psAnim.bindPager(step);
    if (!gsapPager) addEventListener("wheel", e => {
      if (e.target.closest && e.target.closest(".modal, .drawer, .dock-list, .acct-pop")) return;
      if (canScroll(e.target, e.deltaY)) return;
      e.preventDefault();
      const now = Date.now();
      if (moving || now - lastMove < 1350) { acc = 0; return; }
      if (now - accT > 220) acc = 0;
      acc += e.deltaY; accT = now;
      if (Math.abs(acc) > 60) { goto(cur + (acc > 0 ? 1 : -1)); acc = 0; }
    }, { passive: false });
    let ty = null, tt = 0, tgt = null;
    if (!gsapPager) addEventListener("touchstart", e => { ty = e.touches[0].clientY; tt = Date.now(); tgt = e.target; }, { passive: true });
    if (!gsapPager) addEventListener("touchend", e => {
      if (ty == null) return;
      const dy = ty - e.changedTouches[0].clientY; ty = null;
      if (Math.abs(dy) < 70 || Date.now() - tt > 900) return;
      if (tgt && tgt.closest && tgt.closest(".modal, .drawer, .dock-list")) return;
      if (canScroll(tgt, dy)) return;
      goto(cur + (dy > 0 ? 1 : -1));
    }, { passive: true });
    addEventListener("keydown", e => {
      if (e.target.closest && e.target.closest("input, textarea, select, .modal")) return;
      if (["ArrowDown", "PageDown"].includes(e.key) || (e.key === " " && !e.shiftKey)) { e.preventDefault(); goto(cur + 1); }
      if (["ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); goto(cur - 1); }
      if (e.key === "Home") goto(0);
      if (e.key === "End") goto(SECS.length - 1);
    });
    $$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
      const id = a.getAttribute("href").slice(1);
      if (SECS.includes(id)) { e.preventDefault(); go(id); }
    }));
    $$("[data-next]").forEach(b => b.addEventListener("click", () => goto(cur + 1)));
    addEventListener("resize", () => setClearFor(cur, true));
  }

  /* =====================================================================
   *  頂部：帳號、語言、捲動狀態
   * ===================================================================== */
  function bindTop() {
    $("#acctSignin").addEventListener("click", () => { go("submit"); setTimeout(() => $("#authEmail").focus({ preventScroll: true }), 1300); });
    $("#acctBtn").addEventListener("click", e => {
      e.stopPropagation();
      const pop = $("#acctPop"); pop.hidden = !pop.hidden;
      $("#acctBtn").setAttribute("aria-expanded", String(!pop.hidden));
    });
    document.addEventListener("click", e => { if (!e.target.closest(".acct")) $("#acctPop").hidden = true; });
    $("#acctPop").addEventListener("click", async e => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      $("#acctPop").hidden = true;
      if (b.dataset.act === "records") openDrawer();
      if (b.dataset.act === "inbox") { setMode("inbox"); go("board"); }
      if (b.dataset.act === "logout") { try { await D.logout(); toast(L("Signed out. See you soon.", "已登出，下次見")); } catch (err) { toast(errText(err), "bad"); } }
    });
    $$("[data-lang]").forEach(b => b.addEventListener("click", () => { TC.setLang(b.dataset.lang); applyLang(); }));

  }
  function onAuth(user) {
    $("#acctSignin").hidden = !!user;
    $("#acctMe").hidden = !user;
    if (user) { $("#meName").textContent = user.name; $("#meAvatar").textContent = (user.name || "?").slice(0, 1); }
    else { $("#drawer").hidden = true; $("#acctPop").hidden = true; }
    $("#authForm").hidden = !!user;
    $("#postForm").hidden = !user;
    $("#inboxTab").hidden = !user;
    if (!user && mode === "inbox") setMode("bulletin");
    renderAll();
  }

  /* =====================================================================
   *  右下隱藏式選單：滑鼠靠近淡入；手機固定顯示，點一下展開
   * ===================================================================== */
  const dock = () => $("#dock");
  function dockOpen(v) {
    dock().classList.toggle("open", v);
    $("#dockBtn").setAttribute("aria-expanded", String(v));
  }
  function bindDock() {
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    addEventListener("mousemove", e => {
      if (!fine.matches) return;
      const near = innerWidth - e.clientX < 280 && innerHeight - e.clientY < 260;
      dock().classList.toggle("near", near || dock().classList.contains("open"));
    }, { passive: true });
    $("#dockBtn").addEventListener("click", e => { e.stopPropagation(); dockOpen(!dock().classList.contains("open")); });
    document.addEventListener("click", e => { if (!e.target.closest("#dock")) dockOpen(false); });
    $$("#dockList a[data-go]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); dockOpen(false); go(a.dataset.go); }));

  }

  function bindReveal() {}

  /* =====================================================================
   *  ① 首頁
   * ===================================================================== */
  function heroRender() {}

  /* =====================================================================
   *  ② 投稿：左邊 5 秒自動換照片；右邊登入 / 投稿
   * ===================================================================== */
  let scI = 0, scTimer = 0, scSig = "";
  function showcase() {
    const imgs = publicImages().slice(0, 10);
    const stage = $("#scStage");
    const sig = imgs.map(p => p.id).join(",") + TC.lang;
    if (sig !== scSig) {
      scSig = sig; stage.textContent = "";
      imgs.forEach(p => { const i = el("img"); i.src = p.image; i.alt = ""; i.loading = "lazy"; i.addEventListener("click", () => openPost(p)); stage.appendChild(i); });
    }
    if (!imgs.length) {
      clearInterval(scTimer);
      stage.appendChild(el("div", "ph-empty", L("No photographs yet — yours could be the first.", "還沒有任何照片，第一張就等你上傳。")));
      $("#scCap").textContent = ""; stage.onclick = null; stage.style.cursor = "";
      return;
    }
    const show = () => {
      const all = [...stage.children];
      const k = scI % all.length;
      all.forEach((im, j) => im.classList.toggle("on", j === k));
      const p = imgs[k];
      $("#scCap").textContent = [L("Anonymous", "匿名"), placeOf(p), p.meta && p.meta.takenAt ? TC.places.fmtTime(p) : ""].filter(Boolean).join(" · ");
      const bar = $("#scBar"); bar.classList.remove("run"); void bar.offsetWidth; bar.classList.add("run");
      stage.style.cursor = "pointer"; stage.onclick = () => openPost(p);
    };
    show();
    clearInterval(scTimer);
    scTimer = setInterval(() => { scI++; show(); }, 5000);
  }

  let authMode = "login";
  function setAuthMode(m) {
    authMode = m;
    const reg = m === "register";
    $("#nameField").hidden = !reg;
    $("#authTitle").textContent = reg ? L("Create an account", "建立帳號") : L("Sign in", "登入");
    $("#authKicker").textContent = reg ? L("Join PhotoShare", "加入 PhotoShare") : L("Welcome back", "歡迎回來");
    $("#authSubmit").textContent = reg ? L("Create account", "建立帳號") : L("Sign in", "登入");
    $("#authToggle").textContent = reg ? L("I have an account", "我已經有帳號") : L("Create account", "建立帳號");
    $("#authPass").autocomplete = reg ? "new-password" : "current-password";
  }
  function bindAuth() {
    $("#authToggle").addEventListener("click", () => { setAuthMode(authMode === "login" ? "register" : "login"); $("#authErr").textContent = ""; });
    $("#authForm").addEventListener("submit", async e => {
      e.preventDefault();
      const btn = $("#authSubmit"); btn.disabled = true; $("#authErr").textContent = "";
      const data = { name: $("#authName").value, email: $("#authEmail").value, password: $("#authPass").value };
      try {
        if (authMode === "register") await D.register(data); else await D.login(data);
        $("#authPass").value = "";
        toast(authMode === "register" ? L(`Welcome, ${D.user.name}.`, `歡迎加入，${D.user.name}`) : L(`Welcome back, ${D.user.name}.`, `歡迎回來，${D.user.name}`));
      } catch (err) { $("#authErr").textContent = errText(err); }
      finally { btn.disabled = false; }
    });
  }

  let postType = "image", pendingImage = "", pendingExif = {}, aiSrc = "", pendingMeta = null, pendingSources = {}, aiCaption = false, visibility = "public", busy = false;
  function hint(msg, bad) { const h = $("#formHint"); h.textContent = msg || ""; h.classList.toggle("bad", !!bad); }
  function setPostType(t) {
    postType = t;
    $$("#postForm [data-type]").forEach(b => b.classList.toggle("on", b.dataset.type === t));
    $("#postForm").classList.toggle("text-mode", t === "text");
    $("#captionLabel").textContent = t === "image" ? L("Caption", "照片說明") : L("Your note", "想說的話");
  }
  function setVis(v) {
    visibility = v;
    $$("#postForm [data-vis]").forEach(b => b.classList.toggle("on", b.dataset.vis === v));
    $("#toSelect").hidden = v !== "private";
    if (v === "private") loadDirectory();
  }
  async function loadDirectory() {
    const sel = $("#toSelect"), cur = sel.value;
    const list = await D.directory().catch(() => []);
    sel.textContent = "";
    const o0 = el("option", "", L("Choose someone…", "選擇對象…")); o0.value = ""; sel.appendChild(o0);
    list.forEach(u => { const o = el("option", "", u.name); o.value = u.uid; sel.appendChild(o); });
    if (cur) sel.value = cur;
  }
  async function takeFile(file) {
    try {
      hint(L("Preparing the photograph…", "照片處理中…"));
      pendingExif = await TC.exif.read(file);
      aiSrc = await TC.img.compress(file, { maxSide: 1024, maxChars: 4e6 });
      pendingImage = await TC.img.compress(file, D.imageOptions());
      pendingSources = {}; pendingMeta = null;
      const e = pendingExif;
      if (e.takenAt || e.gps || e.camera) {
        pendingMeta = { takenAt: e.takenAt || "", gps: e.gps, spec: { camera: e.camera || "", focal: e.focal35 || e.focal || "", aperture: e.aperture || "", shutter: e.shutter || "", iso: e.iso || "" } };
        if (e.takenAt) pendingSources.takenAt = "exif";
        if (e.camera || e.aperture) pendingSources.spec = "exif";
      }
      const pv = $("#dropPreview"); pv.src = pendingImage; pv.hidden = false;
      $("#dropText").textContent = L("Click to choose another", "點一下可以換一張");
      drawMetaSum();
      hint(e.takenAt || e.gps
        ? L(`Found photo data (${[e.takenAt && "time", e.gps && "GPS", e.camera && "camera"].filter(Boolean).join(", ")}). Press AI auto-fill to complete the rest.`,
            `已讀到照片資料（${[e.takenAt && "時間", e.gps && "GPS", e.camera && "器材"].filter(Boolean).join("、")}），按「AI 一鍵填寫」補完其他欄位。`)
        : L("Press AI auto-fill and let it describe the time, place, composition and technique.", "按「AI 一鍵填寫」，讓 AI 幫你填時間、地點、構圖和手法。"));
    } catch (err) { hint(errText(err), true); }
  }
  function drawMetaSum() {
    const box = $("#metaSum"); box.textContent = "";
    box.appendChild(TC.meta.summary(pendingMeta));
    if (box.childNodes.length) {
      const ed = el("button", "chip", L("Edit", "編輯")); ed.type = "button";
      ed.addEventListener("click", () => $("#btnMetaEdit").click());
      box.appendChild(ed);
    }
    box.hidden = !box.childNodes.length;
    $("#btnAiFill").disabled = !aiSrc; $("#btnMetaEdit").disabled = !aiSrc;
  }
  function takeMeta(r) {
    if (!r) return;
    pendingMeta = r.meta; pendingSources = r.meta.sources || {};
    const cur = $("#postText").value.trim();
    if (r.caption && (!cur || aiCaption)) { $("#postText").value = r.caption.slice(0, TC.config.maxTextLength); aiCaption = true; }
    drawMetaSum();
    hint(L("Details applied — check them, then publish.", "照片資訊已套用，確認後按「發布」。"));
  }
  function bindPost() {
    $$("#postForm [data-type]").forEach(b => b.addEventListener("click", () => setPostType(b.dataset.type)));
    $$("#postForm [data-vis]").forEach(b => b.addEventListener("click", () => setVis(b.dataset.vis)));
    const drop = $("#drop"), input = $("#fileInput");
    input.addEventListener("change", async () => { if (input.files[0]) await takeFile(input.files[0]); input.value = ""; });
    ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) takeFile(f); });
    $("#btnAiFill").addEventListener("click", async () => {
      if (!aiSrc) return;
      const cur = $("#postText").value.trim();
      const gps = (pendingMeta && pendingMeta.gps) || pendingExif.gps;
      const r = await TC.meta.fill({ src: aiSrc, exif: pendingExif, hint: $("#aiHint").value.trim() || cur, gps, near: TC.places.near(gps, posts), base: pendingMeta, baseSources: pendingSources, caption: aiCaption ? "" : cur });
      takeMeta(r);
    });
    $("#btnMetaEdit").addEventListener("click", async () => {
      if (!aiSrc) return;
      const r = await TC.meta.edit({ src: aiSrc, meta: pendingMeta, gps: (pendingMeta && pendingMeta.gps) || pendingExif.gps, baseSources: pendingSources, caption: $("#postText").value.trim() });
      takeMeta(r);
    });
    $("#postForm").addEventListener("submit", async e => {
      e.preventDefault();
      if (busy) return;
      busy = true; $("#btnSend").disabled = true;
      try {
        const sel = $("#toSelect");
        const payload = { type: postType, text: $("#postText").value, image: pendingImage, meta: pendingMeta };
        let sentTo = "";
        if (visibility === "private") {
          if (!sel.value) throw Object.assign(new Error(), { userMessage: L("Choose who to send it to.", "請選擇要寄給誰") });
          sentTo = sel.options[sel.selectedIndex].text;
          await D.sendMessage(Object.assign({ to: sel.value, toName: sentTo }, payload));
        } else await D.addPost(payload);
        const hadPlace = pendingMeta && pendingMeta.place;
        $("#postText").value = ""; $("#aiHint").value = "";
        pendingImage = ""; aiSrc = ""; pendingExif = {}; pendingMeta = null; pendingSources = {}; aiCaption = false;
        $("#dropPreview").hidden = true; $("#dropPreview").removeAttribute("src");
        $("#dropText").textContent = I.dropText[TC.lang === "en" ? 0 : 1];
        drawMetaSum();
        hint(sentTo ? L(`Sent privately to ${sentTo}. Only the two of you can see it.`, `已私下寄給「${sentTo}」，只有你們兩個看得到。`)
          : L("Published anonymously." + (hadPlace ? " It now echoes with others from the same place." : ""), "已匿名發布。" + (hadPlace ? "同地點的照片也收進「回聲」了。" : "")));
        if (sentTo) setVis("public");
      } catch (err) { hint(errText(err), true); }
      finally { busy = false; $("#btnSend").disabled = false; }
    });
  }
  function startPostAt(place, gps) {
    setPostType("image");
    pendingMeta = Object.assign({}, pendingMeta || {}, { place, gps: gps || undefined });
    pendingSources = Object.assign({}, pendingSources, { place: "user" });
    drawMetaSum();
    go("submit");
    if (D.user) hint(L(`Place set to “${TC.tr(place)}”. Choose a photograph you took there.`, `已帶入地點「${place}」，選一張你在這裡拍的照片吧！`));
    else setTimeout(() => $("#authEmail").focus({ preventScroll: true }), 1300);
  }

  /* =====================================================================
   *  ③ Echoes
   * ===================================================================== */
  let groups = [], gKey = "", gIdx = 0, compare = false, cmpB = 0, echoCtrl = null;
  function renderEchoes() {
    groups = TC.places.groups(posts).filter(g => g.posts.length > 1).concat(TC.places.groups(posts).filter(g => g.posts.length === 1));
    if (!groups.some(g => g.key === gKey)) { gKey = groups[0] ? groups[0].key : ""; gIdx = groups[0] ? groups[0].posts.length - 1 : 0; }
    const pick = g => { gKey = g.key; gIdx = g.posts.length - 1; compare = false; $("#echoNote").hidden = true; renderEchoes(); };
    if (TC.vue) {
      // Vue 元件繪製地點清單（js/ps-vue.js）
      TC.vue.places.set(groups.slice(0, 6), gKey, { L, pick });
    } else {
      const tabs = $("#placeTabs"); tabs.textContent = "";
      groups.slice(0, 6).forEach(g => {
        const b = el("button"); b.type = "button"; b.classList.toggle("on", g.key === gKey);
        const parts = TC.tr(g.name).split(/\s*[·・,]\s*/).filter(Boolean);
        b.appendChild(el("b", "", parts.length > 1 ? parts.slice(1).join(" · ") : parts[0] || ""));
        b.appendChild(el("small", "", [parts.length > 1 ? parts[0] : "", L(`${g.posts.length} moment${g.posts.length > 1 ? "s" : ""}`, `${g.posts.length} 個時刻`)].filter(Boolean).join(" · ")));
        b.addEventListener("click", () => pick(g));
        tabs.appendChild(b);
      });
    }
    const g = groups.find(x => x.key === gKey);
    const stageBox = $("#echoFrame").closest(".echo-stage");
    stageBox.classList.toggle("is-empty", !g);
    if (!g) {
      const info = $("#echoInfo"); info.textContent = "";
      info.appendChild(el("p", "ph-empty-note", L("Echoes gathers photographs taken at the same place. Add a place (or let your photo's GPS fill it in) when you contribute, and moments from the same spot will line up here.",
        "Echoes 會把在同一個地點拍的照片排在一起。投稿時填上地點（或讓照片的 GPS 自動帶入），同一個地方的不同時刻就會出現在這裡。")));
      const fr = $("#echoFrame"); fr.textContent = "";
      fr.appendChild(el("div", "ph-empty", L("No places yet.", "還沒有地點。")));
      $("#echoThumbs").textContent = "";
      return;
    }
    gIdx = Math.max(0, Math.min(gIdx, g.posts.length - 1));
    const p = g.posts[gIdx];
    // 左：資訊
    const info = $("#echoInfo"); info.textContent = "";
    info.appendChild(el("p", "idx", `${String(gIdx + 1).padStart(2, "0")} / ${String(g.posts.length).padStart(2, "0")} — ${TC.tr(g.name)}`));
    info.appendChild(el("p", "when", p.meta.takenAt ? TC.places.fmtTime(p).replace(/( · |\s)\d\d:\d\d$/, "") : L("Date unknown", "時間未知")));
    info.appendChild(el("p", "tod", [TC.tr(p.meta.timeOfDay), seasonOf(p), p.meta.takenAt && p.meta.takenAt.slice(11, 16)].filter(Boolean).join(" · ")));
    const dl = el("dl");
    const prev = g.posts[gIdx - 1];
    const sp = x => (x && x.meta.spec) || {};
    const rows = [
      [L("Camera", "器材"), q => sp(q).camera],
      [L("Settings", "參數"), q => [sp(q).focal, sp(q).aperture, sp(q).shutter, sp(q).iso].filter(Boolean).join(" · ")],
      [L("Angle", "角度"), q => TC.tr(q.meta.angle)],
      [L("Composition", "構圖"), q => TC.trList(q.meta.composition).join(", ")],
      [L("Technique", "手法"), q => TC.trList(q.meta.techniques).join(", ")],
      [L("Shared by", "投稿"), q => TC.anon.post(q)]
    ];
    rows.forEach(([k, f]) => {
      const v = f(p); if (!v) return;
      dl.appendChild(el("dt", "", k));
      const dd = el("dd", prev && f(prev) && f(prev) !== v && k !== L("Shared by", "投稿") ? "diff" : "", v);
      dl.appendChild(dd);
    });
    info.appendChild(dl);
    const acts = el("div", "acts");
    const bc = el("button", "link-arrow", compare ? L("Back to single view", "回到單張檢視") : L("Compare two moments", "對照兩個時刻")); bc.type = "button";
    bc.addEventListener("click", () => { compare = !compare; cmpB = gIdx === 0 ? g.posts.length - 1 : 0; renderEchoes(); });
    const bh = el("button", "link-arrow", L("I've been here too", "我也在這裡拍過")); bh.type = "button";
    bh.addEventListener("click", () => startPostAt(g.name, g.gps));
    const ba = el("button", "btn ai sm"); ba.type = "button"; ba.innerHTML = "<i>✦</i> "; ba.appendChild(document.createTextNode(L("AI echo note", "AI 寫一段回聲")));
    ba.addEventListener("click", () => echoNote(g, ba));
    const bo = el("button", "link-arrow", L("Open this photograph", "打開這張照片")); bo.type = "button";
    bo.addEventListener("click", () => openPost(p));
    acts.append(bc, bo, bh, ba);
    info.appendChild(acts);
    // 右：大圖或對照
    const fr = $("#echoFrame"); fr.textContent = "";
    if (compare && g.posts.length > 1) {
      const b = g.posts[cmpB === gIdx ? (gIdx + 1) % g.posts.length : cmpB];
      const ib = el("img", "cmp-b"); ib.src = b.image; ib.alt = "";
      const ca = el("div", "cmp-a"); const ia = el("img"); ia.src = p.image; ia.alt = ""; ca.appendChild(ia);
      const line = el("div", "cmp-line");
      const range = el("input"); range.type = "range"; range.min = 0; range.max = 100; range.value = 50; range.setAttribute("aria-label", L("Drag to compare", "拖曳對照"));
      const tag = (q, side) => { const t = el("div", "cmp-tag " + side); t.appendChild(document.createTextNode(TC.places.fmtTime(q))); t.appendChild(el("small", "", [TC.tr(q.meta.timeOfDay), seasonOf(q)].filter(Boolean).join(" · "))); return t; };
      fr.append(ib, ca, line, range, tag(p, "l"), tag(b, "r"));
      const set = x => { ca.style.clipPath = `inset(0 ${100 - x}% 0 0)`; line.style.left = x + "%"; };
      range.addEventListener("input", () => set(+range.value)); set(50);
    } else {
      const im = el("img"); im.src = p.image; im.alt = p.text ? TC.tr(p.text) : "";
      im.style.cursor = "pointer"; im.addEventListener("click", () => openPost(p));
      fr.appendChild(im);
      if (p.text) fr.appendChild(el("p", "over", "“" + TC.tr(p.text) + "”"));
    }
    $("#echoPrev").onclick = () => { gIdx = (gIdx - 1 + g.posts.length) % g.posts.length; renderEchoes(); };
    $("#echoNext").onclick = () => { gIdx = (gIdx + 1) % g.posts.length; renderEchoes(); };
    $("#echoPrev").hidden = $("#echoNext").hidden = g.posts.length < 2;
    const th = $("#echoThumbs"); th.textContent = "";
    g.posts.forEach((q, i) => {
      const b = el("button"); b.type = "button"; b.classList.toggle("on", i === gIdx);
      const im = el("img"); im.src = q.image; im.alt = ""; b.appendChild(im);
      b.appendChild(el("span", "", q.meta.takenAt ? q.meta.takenAt.slice(0, 4) + (q.meta.timeOfDay ? " · " + TC.tr(q.meta.timeOfDay) : "") : "—"));
      b.addEventListener("click", () => { if (compare) cmpB = i; else gIdx = i; renderEchoes(); });
      th.appendChild(b);
    });
  }
  function seasonOf(p) {
    const s = TC.places.season(p);
    return s ? L({ 春: "Spring", 夏: "Summer", 秋: "Autumn", 冬: "Winter" }[s], s + "天") : "";
  }
  async function echoNote(g, btn) {
    if (echoCtrl) echoCtrl.abort();
    echoCtrl = new AbortController();
    const box = $("#echoNote"), out = $("#echoText");
    box.hidden = false; btn.disabled = true;
    out.textContent = L("Listening to the echoes of this place", "AI 正在翻閱這個地點的時光"); out.classList.add("loading");
    try {
      const r = await TC.ai.resonance(TC.tr(g.name), g.posts, { signal: echoCtrl.signal, onText: x => { if (x && x.text && x.text !== "Thinking...") { out.classList.remove("loading"); out.textContent = x.text; } } });
      out.classList.remove("loading");
      out.textContent = r.text + (r.offline ? L("  (offline note)", "（離線推測）") : "");
    } catch (e) {
      out.classList.remove("loading");
      if (!(e && e.name === "AbortError")) out.textContent = e && e.code === "rate_limited" ? L("The AI is busy — try again shortly.", "AI 使用次數暫時用完了，等一下再試。") : L("The AI isn't available right now.", "AI 暫時無法使用。");
    } finally { btn.disabled = false; }
  }
  function openEchoesFor(p) {
    const g = TC.places.groups(posts).find(x => x.posts.some(q => q.id === p.id));
    if (!g) return;
    gKey = g.key; gIdx = g.posts.findIndex(q => q.id === p.id); compare = false;
    renderEchoes(); go("echoes");
  }

  /* =====================================================================
   *  ④ The Board
   * ===================================================================== */
  let mode = "bulletin", query = "";
  function setMode(m) {
    mode = m;
    $$("#modeTabs [data-mode]").forEach(b => b.classList.toggle("on", b.dataset.mode === m));
    renderBoard();
  }
  function hay(p) {
    const m = p.meta || {}, sp = m.spec || {};
    return [p.text, TC.tr(p.text), m.place, TC.tr(m.place), m.angle, m.timeOfDay, sp.camera].concat(m.composition || [], m.techniques || [], m.category || [], TC.trList(m.composition), TC.trList(m.techniques), TC.trList(m.category))
      .filter(Boolean).join(" ").toLowerCase();
  }
  /* 留言板 Bulletin：卡片在墨水裡緩緩漂流（像被水流帶著） */
  const river = { items: [], paused: false, sig: "", t: 0, on: false };
  function setRiver(list) {
    const holder = $("#riverItems");
    const items = list.slice(0, innerWidth < 860 ? 8 : 14);
    const sig = items.map(p => p.id + p.updatedAt).join(",") + TC.lang + innerWidth;
    if (sig !== river.sig) {
      river.sig = sig; holder.textContent = "";
      river.items = items.map((p, i) => {
        const el = riverCard(p); holder.appendChild(el);
        el.addEventListener("mouseenter", () => { river.paused = true; });
        el.addEventListener("mouseleave", () => { river.paused = false; });
        return { el, u: i / items.length, lane: (i * 0.618) % 1, ph: i * 1.7, r: ((i * 53) % 7) - 3 };
      });
    }
    river.on = true;
  }
  function riverLoop(now) {
    requestAnimationFrame(riverLoop);
    if (!river.on || cur !== 3 || mode !== "bulletin") return;
    const box = $("#river"); if (!box || box.hidden) return;
    const W = box.clientWidth, H = box.clientHeight;
    const dt = Math.min(.05, (now - (river.last || now)) / 1000); river.last = now;
    if (!river.paused) river.t += dt;
    river.items.forEach(it => {
      const sz = it.el.offsetWidth || 150, hh = it.el.offsetHeight || 140;
      const u = (it.u + river.t * .018) % 1;                       // 由右往左慢慢流
      const x = (1.08 - u * 1.16) * (W + sz) - sz;
      const base = .12 + it.lane * .7;
      const y = (base + Math.sin(u * 6.28 * 1.2 + it.ph) * .08 + Math.sin(river.t * .5 + it.ph) * .02) * (H - hh);
      const rot = it.r + Math.sin(river.t * .6 + it.ph) * 1.5;
      const fade = Math.min(1, Math.min(u, 1 - u) * 10);
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`;
      it.el.style.opacity = fade.toFixed(3);
      it.el.style.zIndex = String(Math.round(it.lane * 20));
    });
  }
  requestAnimationFrame(riverLoop);
  function riverCard(p) {
    const b = el("button", "rv" + (p.type === "image" ? "" : " txt")); b.type = "button";
    if (p.type === "image") {
      b.style.setProperty("--w", (innerWidth < 860 ? 120 : Math.round(innerHeight * .12 + (p.id.length % 3) * 18)) + "px");
      const im = el("img"); im.src = p.image; im.alt = ""; im.loading = "lazy"; b.appendChild(im);
      const m = el("span", "rv-meta");
      m.appendChild(el("b", "", placeOf(p) || (p.text ? TC.tr(p.text) : L("Untitled", "未命名"))));
      m.appendChild(el("small", "", whenOf(p)));
      b.appendChild(m);
    } else {
      b.appendChild(el("p", "", TC.tr(p.text)));
      b.appendChild(el("small", "", L("Anonymous", "匿名") + " · " + ago(p.createdAt)));
    }
    b.setAttribute("aria-label", L("Open", "打開") + " " + (placeOf(p) || TC.tr(p.text) || ""));
    b.addEventListener("click", () => openPost(p));
    return b;
  }
  function gridItem(p) {
    const me = D.user;
    if (p.type !== "image") {
      const b = el("button", "gi note"); b.type = "button";
      b.appendChild(el("q", "", TC.tr(p.text)));
      b.appendChild(el("small", "", (p.private ? (p.to === (me && me.uid) ? L("From ", "來自 ") + p.author : L("To ", "寄給 ") + p.toName) : TC.anon.post(p)) + " · " + ago(p.createdAt)));
      b.addEventListener("click", () => openPost(p));
      return b;
    }
    const b = el("button", "gi"); b.type = "button";
    const ph = el("div", "ph"); const pin = el("div", "ph-in"); const im = el("img"); im.src = p.image; im.alt = p.text ? TC.tr(p.text) : ""; im.loading = "lazy"; pin.appendChild(im); ph.appendChild(pin);
    if (p.private) ph.appendChild(el("span", "tag" + (p.to === (me && me.uid) && !p.read ? " new" : ""), p.to === (me && me.uid) ? (p.read ? L("Private", "私訊") : L("New · private", "新私訊")) : L("Sent", "已寄出")));
    b.appendChild(ph);
    const cap = el("div", "cap");
    cap.appendChild(el("b", "", placeOf(p) || (p.text ? TC.tr(p.text) : L("Untitled", "未命名"))));
    cap.appendChild(el("small", "", [whenOf(p), p.private ? (p.to === (me && me.uid) ? L("from ", "來自 ") + p.author : L("to ", "寄給 ") + p.toName) : TC.anon.post(p)].join(" · ")));
    if (p.text && placeOf(p)) cap.appendChild(el("p", "", TC.tr(p.text)));
    b.appendChild(cap);
    b.addEventListener("click", () => openPost(p));
    return b;
  }
  function renderBoard() {
    const me = D.user, q = query.trim().toLowerCase();
    let list;
    if (mode === "inbox") list = messages.map(m => Object.assign({ private: true }, m));
    else list = posts.filter(p => mode === "photos" ? p.type === "image" : mode === "notes" ? p.type === "text" : mode === "mine" ? me && p.mine : true);
    if (q) list = list.filter(p => hay(p).includes(q));
    const river = $("#river"), grid = $("#grid"), empty = $("#boardEmpty");
    const useRiver = mode === "bulletin" && !q;
    river.hidden = !useRiver;
    grid.hidden = useRiver;
    $("#boardCount").textContent = L(`${list.length} item${list.length === 1 ? "" : "s"}`, `${list.length} 則`);
    if (useRiver) {
      setRiver(list);
      empty.hidden = list.length > 0;
      if (!list.length) empty.textContent = L("The board is still empty. Share the first photograph or note.", "留言板還是空的，來分享第一張照片或第一段文字吧。");
      return;
    }
    river.on = false;
    grid.className = "grid" + (mode === "notes" ? " notes" : "");
    if (TC.vue) {
      // Vue 元件繪製清單（js/ps-vue.js）：只更新有變動的卡片，GSAP 進場動畫不會重複觸發
      TC.vue.board.set(list.slice(0, 60), { me, L, open: openPost, placeOf, whenOf, ago, anon: TC.anon.post });
    } else {
      grid.textContent = "";
      const cols = el("div", "grid-cols"); grid.appendChild(cols);
      list.slice(0, 60).forEach(p => cols.appendChild(gridItem(p)));
    }
    empty.hidden = list.length > 0;
    empty.textContent = mode === "inbox" ? L("No private messages yet. Choose “To someone” when you contribute.", "還沒有私訊。投稿時選「指定給某人」就能寄出。")
      : mode === "mine" ? L("You haven't shared anything yet.", "你還沒有投稿。") : L("Nothing matches that search.", "找不到符合的投稿。");
    const n = me ? messages.filter(m => m.to === me.uid && !m.read).length : 0;
    $("#inboxCount").textContent = n; $("#inboxCount").hidden = !n;
  }
  function bindBoard() {
    $$("#modeTabs [data-mode]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
    let t = 0;
    $("#boardSearch").addEventListener("input", e => { clearTimeout(t); t = setTimeout(() => { query = e.target.value; renderBoard(); }, 180); });
  }
  function boardSearch(q) { $("#boardSearch").value = q; query = q; setMode(mode === "bulletin" ? "photos" : mode); go("board"); }

  /* =====================================================================
   *  照片詳情 + AI 解析 + 攝影交流（匿名）
   * ===================================================================== */
  let openId = null, openPriv = false;
  function openPost(p, editMode) {
    if (!p) return;
    openId = p.id; openPriv = !!p.private;
    drawPost(p);
    openModal($("#postModal"));
  }
  function drawPost(p) {
    const body = $("#postBody"); body.textContent = "";
    const me = D.user, mine = !!(me && p.mine);
    if (p.type === "image") { const m = el("div", "d-media"); const im = el("img"); im.src = p.image; im.alt = p.text ? TC.tr(p.text) : ""; m.appendChild(im); body.appendChild(m); }
    else body.appendChild(el("div", "d-note", "“" + TC.tr(p.text) + "”"));
    const side = el("div", "d-side");
    side.appendChild(el("p", "sheet-kicker", p.private ? L("Private message", "私訊") : placeOf(p) || L("Photograph", "照片")));
    if (p.type === "image" && p.text) side.appendChild(el("p", "d-cap", TC.tr(p.text)));
    side.appendChild(el("p", "d-by", [p.private ? (p.to === (me && me.uid) ? L("From ", "來自 ") + p.author : L("To ", "寄給 ") + p.toName) : TC.anon.post(p), ago(p.createdAt), p.edited ? L("edited", "已編輯") : ""].filter(Boolean).join(" · ")));
    const m = p.meta;
    if (m) {
      if (m.ai) side.appendChild(el("span", "d-ai", L("AI-assisted details", "AI 輔助填寫")));
      const dl = el("dl", "d-info");
      const row = (k, v) => {
        if (!v || (Array.isArray(v) && !v.length)) return;
        dl.appendChild(el("dt", "", k));
        const dd = el("dd");
        if (Array.isArray(v)) v.forEach(x => { const b = el("button", "tagbtn", TC.tr(x)); b.type = "button"; b.addEventListener("click", () => { closeModal($("#postModal")); boardSearch(TC.tr(x)); }); dd.appendChild(b); });
        else dd.textContent = v;
        dl.appendChild(dd);
      };
      const sp = m.spec || {};
      row(L("Taken", "時間"), m.takenAt ? TC.places.fmtTime(p) + (m.timeOfDay ? " · " + TC.tr(m.timeOfDay) : "") : TC.tr(m.timeOfDay));
      row(L("Place", "地點"), TC.tr(m.place));
      row(L("Camera", "器材"), [sp.camera, sp.lens].filter(Boolean).join(" · "));
      row(L("Settings", "規格"), [sp.focal, sp.aperture, sp.shutter, sp.iso].filter(Boolean).join(" · "));
      row(L("Angle", "角度"), TC.tr(m.angle));
      row(L("Composition", "構圖"), m.composition);
      row(L("Technique", "手法"), m.techniques);
      row(L("Category", "類別"), m.category);
      side.appendChild(dl);
      if (!p.private) {
        const sib = TC.places.siblings(p, posts);
        if (sib && sib.others.length) {
          const s = el("div", "d-same"); const th = el("div", "th");
          sib.others.slice(0, 3).forEach(o => { const i = el("img"); i.src = o.image; i.alt = ""; th.appendChild(i); });
          s.append(th, el("span", "", L(`${sib.others.length} more moment${sib.others.length > 1 ? "s" : ""} from this place`, `這個地點還有 ${sib.others.length} 個不同時刻`)));
          const g = el("button", "link-arrow", "Echoes"); g.type = "button";
          g.addEventListener("click", () => { closeModal($("#postModal")); openEchoesFor(p); });
          s.appendChild(g); side.appendChild(s);
        }
      }
    }
    if (p.type === "image") {
      const learn = el("div", "d-learn");
      const lb = el("button", "btn ai sm"); lb.type = "button"; lb.innerHTML = "<i>✦</i> "; lb.appendChild(document.createTextNode(L("Read the frame — how was this made?", "AI 解析這張怎麼拍")));
      const out = el("p", "out");
      learn.append(lb, out);
      let ctrl = null;
      lb.addEventListener("click", async () => {
        if (ctrl) ctrl.abort(); ctrl = new AbortController();
        lb.disabled = true; out.textContent = L("Studying the composition and light", "AI 正在看構圖和光線"); out.classList.add("loading");
        try {
          const r = await TC.ai.explain({ src: p.image, meta: m || {}, signal: ctrl.signal, onText: x => { if (x && x.text && x.text !== "Thinking...") { out.classList.remove("loading"); out.textContent = x.text; } } });
          out.classList.remove("loading"); out.textContent = r.text + (r.offline ? L("\n(Offline: based on the details above)", "\n（離線模式：只根據已填的資訊整理）") : "");
        } catch (e) { out.classList.remove("loading"); if (!(e && e.name === "AbortError")) out.textContent = L("The AI isn't available right now.", "AI 暫時無法使用。"); }
        finally { lb.disabled = false; }
      });
      side.appendChild(learn);
    }
    const acts = el("div", "d-acts");
    if (p.private) {
      side.insertBefore(el("p", "d-private", L("Only the sender and the recipient can see this.", "只有寄件人和收件人看得到這則私訊。")), side.children[2] || null);
      if (me && p.to === me.uid && !p.read) D.markRead(p.id).catch(() => {});
      const del = el("button", "btn line sm", L("Delete message", "刪除私訊")); del.type = "button";
      del.addEventListener("click", async () => { openId = null; try { await D.deleteMessage(p.id); closeModal($("#postModal")); toast(L("Deleted.", "已刪除")); } catch (e) { toast(errText(e), "bad"); } });
      acts.appendChild(del);
    } else if (mine) {
      if (p.type === "image") {
        const be = el("button", "btn line sm", L("Edit details", "編輯照片資訊")); be.type = "button";
        be.addEventListener("click", async () => {
          const r = await TC.meta.edit({ src: p.image, meta: p.meta, gps: p.meta && p.meta.gps, baseSources: (p.meta && p.meta.sources) || {}, caption: p.text });
          if (!r) return;
          try { await D.updatePost(p.id, { text: r.caption || p.text, meta: r.meta }); toast(L("Details updated.", "照片資訊已更新")); } catch (e) { toast(errText(e), "bad"); }
        });
        acts.appendChild(be);
      }
      const bd = el("button", "btn line sm", L("Delete", "刪除")); bd.type = "button";
      bd.addEventListener("click", () => {
        if (side.querySelector(".d-confirm")) return;
        const box = el("div", "d-confirm");
        box.appendChild(el("p", "", L("Delete this contribution? This can't be undone.", "確定要刪除這則投稿嗎？刪除後無法復原。")));
        const y = el("button", "btn ink sm", L("Delete", "確定刪除")); y.type = "button";
        const n = el("button", "btn line sm", L("Keep", "取消")); n.type = "button";
        const r = el("div", "row2"); r.append(y, n); box.appendChild(r); acts.after(box);
        n.addEventListener("click", () => box.remove());
        y.addEventListener("click", async () => { openId = null; try { await D.deletePost(p.id); closeModal($("#postModal")); toast(L("Deleted.", "已刪除")); } catch (e) { openId = p.id; toast(errText(e), "bad"); } });
      });
      acts.appendChild(bd);
    }
    if (acts.childNodes.length) side.appendChild(acts);
    if (!p.private && p.type === "image") side.appendChild(talk(p));
    body.appendChild(side);
  }
  function talk(p) {
    const box = el("section", "talk");
    const list = comments.filter(c => c.postId === p.id);
    box.appendChild(el("h4", "", L(`Discussion · ${list.length}`, `攝影交流 · ${list.length}`)));
    const ul = el("ul");
    if (!list.length) ul.appendChild(el("li", "empty", L("No one has spoken yet. Curious how it was made? Ask.", "還沒有人討論。想知道怎麼拍的？問問看吧。")));
    list.forEach(c => {
      const li = el("li");
      const tx = el("span", "tx");
      const t = el("span", "t", TC.tr(c.tag)); t.dataset.t = c.tag; tx.appendChild(t);
      tx.appendChild(document.createTextNode(TC.tr(c.text)));
      const who = el("span", "who"); who.appendChild(el("b", "", TC.anon.comment(c, p, comments))); who.appendChild(document.createTextNode(" · " + ago(c.createdAt)));
      li.append(tx, who);
      if (D.user && c.mine) {
        const d = el("button", "del", L("delete", "刪除")); d.type = "button";
        d.addEventListener("click", () => D.deleteComment(c.id).catch(e => toast(errText(e), "bad")));
        li.appendChild(d);
      }
      ul.appendChild(li);
    });
    box.appendChild(ul);
    if (D.user) {
      const f = el("form", "talk-form");
      const sel = el("select"); sel.setAttribute("aria-label", L("Type", "類型"));
      D.commentTags.forEach(tg => { const o = el("option", "", TC.lang === "en" ? TC.tr(tg) : tg); o.value = tg; sel.appendChild(o); });
      sel.value = "提問";
      const inp = el("input"); inp.maxLength = 200; inp.placeholder = L("Share a thought on composition, ask about technique…", "分享構圖心得、請教拍法、或說說你的共鳴…");
      const send = el("button", "btn ink sm", L("Post", "送出")); send.type = "submit";
      f.append(sel, inp, send);
      f.addEventListener("submit", async e => {
        e.preventDefault(); send.disabled = true;
        try { await D.addComment({ postId: p.id, text: inp.value, tag: sel.value }); inp.value = ""; }
        catch (err) { toast(errText(err), "bad"); } finally { send.disabled = false; }
      });
      box.appendChild(f);
      box.appendChild(el("p", "tiny", L("Everyone appears anonymously — the author is marked “Author”.", "大家都以匿名顯示，作者本人會標示「作者」。")));
    } else {
      const b = el("button", "link-arrow", L("Sign in to join the discussion", "登入後加入討論")); b.type = "button";
      b.addEventListener("click", () => { closeModal($("#postModal")); go("submit"); });
      box.appendChild(b);
    }
    return box;
  }
  function refreshOpen() {
    if (!openId || $("#postModal").hidden) return;
    const p = openPriv ? messages.find(x => x.id === openId) : posts.find(x => x.id === openId);
    if (!p) { if (!openPriv) { closeModal($("#postModal")); toast(L("This contribution was deleted.", "這則投稿已被刪除")); } return; }
    const ae = document.activeElement, typing = ae && ae.closest && ae.closest(".talk-form");
    const val = typing ? ae.value : null;
    const sc = $("#postModal .sheet").scrollTop;
    drawPost(openPriv ? Object.assign({ private: true }, p) : p);
    $("#postModal .sheet").scrollTop = sc;
    if (typing) { const i = $("#postBody .talk-form input"); if (i) { i.value = val; i.focus(); } }
  }

  /* =====================================================================
   *  我的紀錄
   * ===================================================================== */
  let logs = [];
  const actionName = { register: ["Joined", "註冊"], login: ["Signed in", "登入"], logout: ["Signed out", "登出"], create: ["Published", "投稿"], update: ["Edited", "編輯"], delete: ["Deleted", "刪除"], comment: ["Discussed", "交流"], message: ["Sent privately", "私訊"] };
  function openDrawer() { renderMine(); $("#drawer").hidden = false; $("#drawerClose").focus(); }
  function renderMine() {
    const ul = $("#myPosts"); ul.textContent = "";
    const mine = D.user ? posts.filter(p => p.mine) : [];
    if (!mine.length) ul.appendChild(el("li", "empty", L("Nothing yet — your first photograph is waiting.", "還沒有投稿，第一張照片在等你。")));
    mine.forEach(p => {
      const li = el("li");
      let th; if (p.type === "image") { th = el("img", "th"); th.src = p.image; th.alt = ""; } else th = el("span", "th", L("Note", "文字"));
      const info = el("div");
      info.appendChild(el("div", "tx", TC.tr(p.text) || placeOf(p) || L("(no caption)", "（沒有說明）")));
      info.appendChild(el("div", "when", ago(p.createdAt)));
      const b = el("button", "", L("View / edit", "查看 / 編輯")); b.type = "button"; b.addEventListener("click", () => openPost(p));
      info.appendChild(b);
      li.append(th, info); ul.appendChild(li);
    });
    const lg = $("#myLogs"); lg.textContent = "";
    if (!logs.length) lg.appendChild(el("li", "empty", L("No activity yet.", "目前沒有紀錄")));
    logs.forEach(l => { const li = el("li"); const a = actionName[l.action]; li.appendChild(el("span", "", a ? a[TC.lang === "en" ? 0 : 1] : l.action)); li.appendChild(el("time", "", ago(l.at))); lg.appendChild(li); });
  }

  /* =====================================================================
   *  資料進來
   * ===================================================================== */
  let posts = [], comments = [], messages = [], knownP = null, knownM = null;
  const publicImages = () => posts.filter(p => p.type === "image");
  function renderAll() {
    heroRender(); showcase(); renderEchoes(); renderBoard();
    TC.fluid.setGrains(posts, openPost);
    if (!$("#drawer").hidden) renderMine();
    refreshOpen();
  }

  async function start() {
    TC.fluid.init();
    bindTop(); bindDock(); bindReveal(); bindAuth(); bindPost(); bindBoard(); bindPager();
    $("#echoNoteX").addEventListener("click", () => { $("#echoNote").hidden = true; });
    $("#drawerClose").addEventListener("click", () => { $("#drawer").hidden = true; });
    $("#btnSimulate").addEventListener("click", () => D.simulateVisitor().catch(e => toast(errText(e), "bad")));
    TC.meta.init();
    setPostType("image");
    try { await D.init(); } catch (e) { console.error(e); toast(L("Can't reach the server — please try again later.", "無法連線到伺服器，請稍後再試"), "bad"); applyLang(); return; }
    $("#demoBar").hidden = true;
    applyLang();
    D.on("auth", u => onAuth(u));
    D.on("posts", list => {
      posts = list || [];
      if (knownP && D.user) posts.filter(p => !knownP.has(p.id) && !p.mine).forEach(() => toast(L("Someone just shared a new moment.", "有人剛剛分享了新的時刻")));
      knownP = new Set(posts.map(p => p.id));
      renderAll();
    });
    D.on("comments", list => { comments = list || []; refreshOpen(); });
    D.on("messages", list => {
      messages = list || [];
      const me = D.user;
      if (knownM && me) messages.filter(m => m.to === me.uid && !knownM.has(m.id)).forEach(m => toast(L(`A private message from ${m.author}.`, `收到「${m.author}」寄給你的私訊`)));
      knownM = new Set(messages.map(m => m.id));
      const n = me ? messages.filter(m => m.to === me.uid && !m.read).length : 0;
      $("#popInbox").textContent = n; $("#popInbox").hidden = !n; $("#meDot").hidden = !n;
      if (mode === "inbox") renderBoard(); else { $("#inboxCount").textContent = n; $("#inboxCount").hidden = !n; }
      refreshOpen();
    });
    D.on("logs", l => { logs = l || []; if (!$("#drawer").hidden) renderMine(); });
    const h = SECS.indexOf(location.hash.slice(1));
    goto(h > 0 ? h : 0, { instant: true, force: true });
  }
  TC.ps = { openPost, setMode, go, goto: (i, o) => goto(i, o), get cur() { return cur; }, startPostAt, openDrawer, dockOpen, renderEchoes, setCompare: v => { compare = v; renderEchoes(); }, echoNote: () => { const g = groups.find(x => x.key === gKey); const b = $("#echoInfo .btn.ai"); if (g && b) echoNote(g, b); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
