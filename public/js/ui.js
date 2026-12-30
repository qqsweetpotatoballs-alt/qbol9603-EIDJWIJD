/*
 * 介面：頂部列、登入/註冊、投稿表單、作品詳情（編輯/刪除）、我的紀錄、提示訊息、星空與櫻花
 * 所有使用者輸入的文字都用 textContent 放進畫面，避免 XSS。
 */
window.TC = window.TC || {};

(function () {
  const U = TC.ui = {};
  const $ = s => document.querySelector(s);
  const D = TC.data;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* ---------- 時間 ---------- */
  function ago(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 45) return "剛剛";
    if (s < 3600) return Math.round(s / 60) + " 分鐘前";
    if (s < 86400) return Math.round(s / 3600) + " 小時前";
    if (s < 86400 * 7) return Math.round(s / 86400) + " 天前";
    const d = new Date(ms);
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  }

  /* ---------- 提示 ---------- */
  U.toast = function (msg, kind) {
    const t = el("div", "toast" + (kind ? " " + kind : ""), msg);
    $("#toasts").appendChild(t);
    setTimeout(() => { t.style.transition = "opacity .4s"; t.style.opacity = "0"; setTimeout(() => t.remove(), 400); }, 3200);
  };
  const errText = e => (e && e.userMessage) || (e && e.message) || "發生錯誤，請稍後再試";

  /* ---------- 彈窗開關 ---------- */
  let lastFocus = null;
  function openModal(m) {
    lastFocus = document.activeElement;
    m.hidden = false;
    const f = m.querySelector("input:not([type=file]), textarea, button:not(.x)");
    if (f) setTimeout(() => f.focus(), 30);
  }
  function closeModal(m) {
    m.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener("click", e => {
    if (e.target.matches("[data-close]")) closeModal(e.target.closest(".modal"));
    else if (e.target.classList.contains("modal")) closeModal(e.target);
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    document.querySelectorAll(".modal:not([hidden])").forEach(closeModal);
    if (!$("#drawer").hidden) $("#drawer").hidden = true;
  });

  /* ---------- 登入 / 註冊 ---------- */
  let authMode = "login";
  function setAuthMode(m) {
    authMode = m;
    document.querySelectorAll("[data-auth]").forEach(b => b.classList.toggle("on", b.dataset.auth === m));
    $("#nameField").hidden = m !== "register";
    $("#authSubmit").textContent = m === "register" ? "建立帳號" : "登入";
    $("#authPass").autocomplete = m === "register" ? "new-password" : "current-password";
    $("#authErr").textContent = "";
  }
  U.openAuth = function (mode) {
    setAuthMode(mode || "login");
    $("#authNote").textContent = "帳號存在本站伺服器，密碼只以 scrypt 雜湊保存。";
    openModal($("#authModal"));
  };
  function bindAuth() {
    document.querySelectorAll("[data-auth]").forEach(b => b.addEventListener("click", () => setAuthMode(b.dataset.auth)));
    $("#btnLogin").addEventListener("click", () => U.openAuth("login"));
    $("#btnLogin2").addEventListener("click", () => U.openAuth("login"));
    $("#btnLogout").addEventListener("click", async () => {
      try { await D.logout(); U.toast("已登出，下次見"); } catch (e) { U.toast(errText(e), "bad"); }
    });
    $("#authForm").addEventListener("submit", async e => {
      e.preventDefault();
      const btn = $("#authSubmit");
      const data = { name: $("#authName").value, email: $("#authEmail").value, password: $("#authPass").value };
      btn.disabled = true;
      $("#authErr").textContent = "";
      try {
        if (authMode === "register") await D.register(data); else await D.login(data);
        closeModal($("#authModal"));
        $("#authPass").value = "";
        U.toast(authMode === "register" ? `歡迎加入，${D.user.name}！` : `歡迎回來，${D.user.name}`);
      } catch (err) {
        $("#authErr").textContent = errText(err);
      } finally { btn.disabled = false; }
    });
  }

  U.onAuth = function (user) {
    $("#btnLogin").hidden = !!user;
    $("#meBox").hidden = !user;
    $("#btnRecords").hidden = !user;
    $("#postForm").classList.toggle("signed-in", !!user);
    if (user) {
      $("#meName").textContent = user.name;
      $("#meAvatar").textContent = (user.name || "?").slice(0, 1);
    } else {
      $("#drawer").hidden = true;
    }
    renderMine();
  };

  /* ---------- 投稿表單 ---------- */
  let postType = "image", pendingImage = "", busy = false;
  // AI / 照片資訊：原始檔案讀到的 EXIF、給 AI 看的未濾鏡圖片、目前填好的資訊
  let pendingExif = {}, aiSrc = "", pendingMeta = null, pendingSources = {}, aiCaption = false;
  let visibility = "public";
  function setVis(v) {
    visibility = v;
    document.querySelectorAll("#postForm [data-vis]").forEach(b => b.classList.toggle("on", b.dataset.vis === v));
    $("#toPick").hidden = v !== "private";
    if (v === "private") loadDirectory();
  }
  async function loadDirectory() {
    const sel = $("#toSelect");
    const cur = sel.value;
    const list = await D.directory().catch(() => []);
    sel.textContent = "";
    const o0 = el("option", "", "選擇對象…"); o0.value = ""; sel.appendChild(o0);
    list.forEach(u => { const o = el("option", "", u.name); o.value = u.uid; sel.appendChild(o); });
    if (cur) sel.value = cur;
  }
  function setPostType(t) {
    postType = t;
    document.querySelectorAll("#postForm [data-type]").forEach(b => {
      b.classList.toggle("on", b.dataset.type === t);
      b.setAttribute("aria-selected", b.dataset.type === t);
    });
    $("#postForm").classList.toggle("text-mode", t === "text");
    $("#postText").placeholder = t === "image" ? "幫這張圖寫一句話（選填）" : "寫下這一刻…";
    hint("");
  }
  function hint(msg, bad) { const h = $("#formHint"); h.textContent = msg; h.classList.toggle("bad", !!bad); }
  async function takeFile(file, preview, textEl, forPost) {
    try {
      hint("圖片處理中…");
      if (forPost) {
        // 先讀原始檔案裡的拍攝資料（壓縮後就沒了）
        pendingExif = await TC.exif.read(file);
        aiSrc = await TC.img.compress(file, { maxSide: 1024, maxChars: 4e6 });
        pendingSources = {};
        pendingMeta = null;
        const e = pendingExif;
        if (e.takenAt || e.gps || e.camera) {
          pendingMeta = { takenAt: e.takenAt || "", gps: e.gps, spec: { camera: e.camera || "", focal: e.focal35 || e.focal || "", aperture: e.aperture || "", shutter: e.shutter || "", iso: e.iso || "" } };
          if (e.takenAt) pendingSources.takenAt = "exif";
          if (e.camera || e.aperture) pendingSources.spec = "exif";
        }
      }
      const opts = Object.assign({}, D.imageOptions(), { pixel: $("#pixelize").checked });
      const url = await TC.img.compress(file, opts);
      preview.classList.remove("pixel");
      preview.src = url; preview.hidden = false;
      TC.img.markPixel(preview);
      if (textEl) textEl.textContent = "點擊可以換一張";
      hint("");
      if (forPost) {
        drawMetaSum();
        const e = pendingExif;
        hint(e.takenAt || e.gps ? "已讀到照片資料（" + [e.takenAt && "時間", e.gps && "GPS", e.camera && "器材"].filter(Boolean).join("、") + "），按「AI 一鍵填寫」補完其他欄位。" : "按「AI 一鍵填寫」，讓 AI 幫你填時間、地點、構圖和手法。");
      }
      return url;
    } catch (e) { hint(errText(e), true); return ""; }
  }
  function bindForm() {
    document.querySelectorAll("#postForm [data-type]").forEach(b => b.addEventListener("click", () => setPostType(b.dataset.type)));
    const drop = $("#drop"), input = $("#fileInput");
    input.addEventListener("change", async () => {
      if (input.files[0]) pendingImage = await takeFile(input.files[0], $("#dropPreview"), $("#dropText"), true);
      input.value = "";
    });
    ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", async e => {
      const f = e.dataTransfer && e.dataTransfer.files[0];
      if (f) pendingImage = await takeFile(f, $("#dropPreview"), $("#dropText"), true);
    });
    $("#postForm").addEventListener("submit", async e => {
      e.preventDefault();
      if (busy) return;
      if (!D.user) { U.openAuth("login"); return; }
      busy = true;
      $("#btnSend").disabled = true;
      try {
        const sel = $("#toSelect");
        if (visibility === "private") {
          if (!sel.value) throw Object.assign(new Error(), { userMessage: "請選擇要寄給誰" });
          await D.sendMessage({ to: sel.value, toName: sel.options[sel.selectedIndex].text, type: postType, text: $("#postText").value, image: pendingImage, meta: pendingMeta });
        } else {
          await D.addPost({ type: postType, text: $("#postText").value, image: pendingImage, meta: pendingMeta });
        }
        const sentTo = visibility === "private" ? sel.options[sel.selectedIndex].text : "";
        const hadPlace = pendingMeta && pendingMeta.place;
        $("#postText").value = "";
        pendingImage = ""; aiSrc = ""; pendingExif = {}; pendingMeta = null; pendingSources = {}; aiCaption = false;
        $("#aiHint").value = "";
        drawMetaSum();
        $("#dropPreview").hidden = true; $("#dropPreview").removeAttribute("src");
        $("#dropText").textContent = "點擊或拖曳圖片到這裡";
        hint(sentTo ? `私訊已寄給「${sentTo}」，只有你們兩個看得到。` : "UPLOAD OK！已匿名掛上走廊、捲進漩渦，也貼到留言板了。" + (hadPlace ? "同地點的照片也收進「03 同地時光」。" : ""));
        if (sentTo) setVis("public");
        ownPending = true;
      } catch (err) { hint(errText(err), true); }
      finally { busy = false; $("#btnSend").disabled = false; }
    });

    document.querySelectorAll("#postForm [data-vis]").forEach(b => b.addEventListener("click", () => setVis(b.dataset.vis)));
    $("#btnAiFill").addEventListener("click", async () => {
      if (!D.user) { U.openAuth("login"); return; }
      if (!aiSrc) { hint("請先選一張照片", true); return; }
      const cur = $("#postText").value.trim();
      const gps = (pendingMeta && pendingMeta.gps) || pendingExif.gps;
      const r = await TC.meta.fill({ src: aiSrc, exif: pendingExif, hint: $("#aiHint").value.trim() || cur, gps, near: TC.places.near(gps, latest), base: pendingMeta, baseSources: pendingSources, caption: aiCaption ? "" : cur });
      takeMeta(r);
    });
    $("#btnMetaEdit").addEventListener("click", async () => {
      if (!aiSrc) return;
      const r = await TC.meta.edit({ src: aiSrc, meta: pendingMeta, gps: (pendingMeta && pendingMeta.gps) || pendingExif.gps, baseSources: pendingSources, caption: $("#postText").value.trim() });
      takeMeta(r);
    });
  }
  function takeMeta(r) {
    if (!r) return;
    pendingMeta = r.meta; pendingSources = r.meta.sources || {};
    const cur = $("#postText").value.trim();
    if (r.caption && (!cur || aiCaption)) { $("#postText").value = r.caption.slice(0, TC.config.maxTextLength); aiCaption = true; }
    drawMetaSum();
    hint("照片資訊已套用，確認後按「投稿」。");
  }
  function drawMetaSum() {
    const box = $("#metaSum");
    box.textContent = "";
    box.appendChild(TC.meta.summary(pendingMeta));
    if (box.childNodes.length) {
      const ed = el("button", "chip", "編輯"); ed.type = "button";
      ed.addEventListener("click", () => $("#btnMetaEdit").click());
      box.appendChild(ed);
    }
    box.hidden = !box.childNodes.length;
    $("#btnAiFill").disabled = !aiSrc;
    $("#btnMetaEdit").disabled = !aiSrc;
  }
  /** 從「同地時光」按「我也在這裡拍過」：跳到投稿區並帶入地點 */
  U.startPostAt = function (place, gps) {
    setPostType("image");
    pendingMeta = Object.assign({}, pendingMeta || {}, { place, gps: gps || undefined });
    pendingSources = Object.assign({}, pendingSources, { place: "user" });
    drawMetaSum();
    document.getElementById("submit").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
    hint(`已帶入地點「${place}」，選一張你在這裡拍的照片吧！`);
    if (!D.user) setTimeout(() => U.openAuth("login"), 600);
  };

  /* ---------- 作品詳情 / 編輯 / 刪除 ---------- */
  let openId = null, openPriv = false;
  U.openPost = function (post, mode) {
    if (!post) return;
    openId = post.id; openPriv = !!post.private;
    drawPost(post, mode === "edit" ? "edit" : "view");
    openModal($("#postModal"));
    if (mode === "delete") { const b = $("#postBody .pd-del"); if (b) b.click(); }
  };
  function drawPost(p, state) {
    const body = $("#postBody");
    body.textContent = "";
    const mine = !!(D.user && p.mine);
    if (state === "edit") return drawEdit(p, body);

    if (p.type === "image") {
      const m = el("div", "pd-media"); const img = el("img"); img.src = p.image; img.alt = p.text || "投稿圖片"; TC.img.markPixel(img); m.appendChild(img); body.appendChild(m);
      if (p.text) body.appendChild(el("p", "pd-text", p.text));
    } else body.appendChild(el("div", "pd-note", p.text));

    const meta = el("div", "pd-meta");
    meta.appendChild(el("span", "", p.private ? (p.mine ? "寄給 " + p.toName : "來自 " + p.author) : "by " + TC.anon.post(p)));
    meta.appendChild(el("span", "", ago(p.createdAt)));
    if (p.edited) meta.appendChild(el("span", "", "已編輯"));
    if (p.seed) meta.appendChild(el("span", "tag", "示範內容"));
    if (mine) meta.appendChild(el("span", "tag", "我的投稿"));
    body.appendChild(meta);

    if (p.type === "image") drawInfo(p, body);

    if (p.private) {
      body.appendChild(el("p", "pd-private", "🔒 私訊：只有寄件人和收件人看得到"));
      if (D.user && p.to === D.user.uid && !p.read) D.markRead(p.id).catch(() => {});
      const act = el("div", "pd-actions");
      const del = el("button", "btn ghost", "刪除這則私訊"); del.type = "button";
      del.addEventListener("click", async () => { openId = null; try { await D.deleteMessage(p.id); closeModal($("#postModal")); U.toast("已刪除"); } catch (e) { U.toast(errText(e), "bad"); } });
      act.appendChild(del); body.appendChild(act);
      return;
    }

    if (mine) {
    const act = el("div", "pd-actions");
    const bEdit = el("button", "btn", "編輯"); bEdit.type = "button";
    const bDel = el("button", "btn ghost pd-del", "刪除"); bDel.type = "button";
    act.append(bEdit, bDel);
    body.appendChild(act);
    bEdit.addEventListener("click", () => drawPost(p, "edit"));
    bDel.addEventListener("click", () => {
      if (body.querySelector(".pd-confirm")) return;
      const box = el("div", "pd-confirm");
      box.appendChild(el("p", "", "確定要刪除這則投稿嗎？刪除後無法復原。"));
      const yes = el("button", "btn danger sm", "確定刪除"); yes.type = "button";
      const no = el("button", "btn ghost sm", "取消"); no.type = "button";
      const row = el("div", "pd-actions"); row.style.marginTop = "0"; row.append(yes, no); box.appendChild(row);
      act.after(box);
      no.addEventListener("click", () => box.remove());
      yes.addEventListener("click", async () => {
        yes.disabled = true;
        openId = null; // 自己刪的，不要再跳「已被刪除」的提示
        try { await D.deletePost(p.id); closeModal($("#postModal")); U.toast("已刪除"); }
        catch (e) { openId = p.id; U.toast(errText(e), "bad"); yes.disabled = false; }
      });
    });
    if (p.type === "image") {
      const bMeta = el("button", "btn ghost", "編輯照片資訊"); bMeta.type = "button";
      act.insertBefore(bMeta, bDel);
      bMeta.addEventListener("click", async () => {
        const r = await TC.meta.edit({ src: p.image, meta: p.meta, gps: p.meta && p.meta.gps, baseSources: (p.meta && p.meta.sources) || {}, caption: p.text });
        if (!r) return;
        try { await D.updatePost(p.id, { text: r.caption || p.text, meta: r.meta }); U.toast("照片資訊已更新"); }
        catch (e) { U.toast(errText(e), "bad"); }
      });
    }
    }
    if (p.type === "image") drawTalk(p, body);
  }

  /* ---------- 照片資訊 / 同地時光 / AI 解析拍法 ---------- */
  function drawInfo(p, body) {
    const m = p.meta;
    if (m) {
      const box = el("dl", "pd-info");
      const h = el("h4", "", "PHOTO_INFO");
      if (m.ai) h.appendChild(el("span", "ai-tag", "✦ AI 輔助填寫"));
      box.appendChild(h);
      const row = (k, v) => {
        if (!v || (Array.isArray(v) && !v.length)) return;
        box.appendChild(el("dt", "", k));
        const dd = el("dd");
        if (Array.isArray(v)) v.forEach(x => {
          const b = el("button", "tagbtn", "#" + x); b.type = "button"; b.title = "在留言板搜尋這個標籤";
          b.addEventListener("click", () => { closeModal($("#postModal")); TC.board.search(x); });
          dd.appendChild(b);
        });
        else dd.textContent = v;
        box.appendChild(dd);
      };
      const sp = m.spec || {};
      row("日期時間", m.takenAt ? TC.places.fmtTime(p) + (m.timeOfDay ? " · " + m.timeOfDay : "") : m.timeOfDay);
      row("地點", m.place);
      row("器材", [sp.camera, sp.lens].filter(Boolean).join(" · "));
      row("規格", [sp.focal, sp.aperture, sp.shutter, sp.iso].filter(Boolean).join(" · "));
      row("拍攝角度", m.angle);
      row("攝影構圖", m.composition);
      row("拍攝手法", m.techniques);
      row("類別", m.category);
      body.appendChild(box);

      const sib = TC.places.siblings(p, latest);
      if (sib && sib.others.length) {
        const s = el("div", "pd-same");
        const th = el("div", "thumbs");
        sib.others.slice(0, 3).forEach(o => { const i = el("img"); i.src = o.image; i.alt = ""; th.appendChild(i); });
        s.append(th, el("span", "", `同一個地點還有 ${sib.others.length} 張不同時間的照片`));
        const go = el("button", "btn sm", "時光對照 →"); go.type = "button";
        go.addEventListener("click", () => { closeModal($("#postModal")); TC.places.open(p); });
        s.appendChild(go);
        body.appendChild(s);
      }
    }
    const learn = el("div", "pd-learn");
    const lb = el("button", "btn ai sm", "✦ AI 解析這張怎麼拍"); lb.type = "button";
    const out = el("p", "out");
    learn.append(lb, out);
    let ctrl = null;
    lb.addEventListener("click", async () => {
      if (ctrl) ctrl.abort();
      ctrl = new AbortController();
      lb.disabled = true; out.textContent = "AI 正在看構圖和光線…"; out.classList.add("loading");
      try {
        const r = await TC.ai.explain({ src: p.image, meta: m || {}, signal: ctrl.signal, onText: x => { if (x && x.text && x.text !== "Thinking...") { out.classList.remove("loading"); out.textContent = x.text; } } });
        out.classList.remove("loading");
        out.textContent = r.text + (r.offline ? "\n（離線模式：只根據已填的資訊整理）" : "");
      } catch (e) {
        out.classList.remove("loading");
        if (!(e && e.name === "AbortError")) out.textContent = e && e.code === "rate_limited" ? "AI 使用次數暫時用完了，等一下再試。" : "AI 暫時無法使用。";
      } finally { lb.disabled = false; }
    });
    body.appendChild(learn);
  }

  /* ---------- 攝影交流 ---------- */
  let comments = [];
  function drawTalk(p, body) {
    const old = body.querySelector(".talk");
    const box = el("section", "talk");
    const list = comments.filter(c => c.postId === p.id);
    box.appendChild(el("h4", "", `攝影交流 // ${list.length}`));
    const ul = el("ul");
    if (!list.length) ul.appendChild(el("li", "empty", "還沒有人討論。想知道怎麼拍的？問問作者吧！"));
    list.forEach(c => {
      const li = el("li");
      const t = el("span", "t", c.tag); t.dataset.t = c.tag;
      li.append(t, el("span", "tx", c.text), el("span", "who", `${TC.anon.comment(c, p, comments)} · ${ago(c.createdAt)}`));
      if (D.user && c.mine) {
        const d = el("button", "del", "刪除"); d.type = "button";
        d.addEventListener("click", () => D.deleteComment(c.id).catch(e => U.toast(errText(e), "bad")));
        li.appendChild(d);
      }
      ul.appendChild(li);
    });
    box.appendChild(ul);
    if (D.user) {
      const f = el("form", "talk-form");
      const sel = el("select"); sel.setAttribute("aria-label", "留言類型");
      D.commentTags.forEach(t => { const o = el("option", "", t); o.value = t; sel.appendChild(o); });
      sel.value = "提問";
      const inp = el("input"); inp.maxLength = 200; inp.placeholder = "分享構圖心得、請教拍法、或說說你的共鳴…";
      const send = el("button", "btn sm", "送出"); send.type = "submit";
      f.append(sel, inp, send);
      f.addEventListener("submit", async e => {
        e.preventDefault();
        send.disabled = true;
        try { await D.addComment({ postId: p.id, text: inp.value, tag: sel.value }); inp.value = ""; }
        catch (err) { U.toast(errText(err), "bad"); }
        finally { send.disabled = false; }
      });
      box.appendChild(f);
    } else {
      const lk = el("p", "talk-locked", "登入後就能加入攝影交流。 ");
      const b = el("button", "btn ghost sm", "登入"); b.type = "button";
      b.addEventListener("click", () => U.openAuth("login"));
      lk.appendChild(b); box.appendChild(lk);
    }
    if (old) old.replaceWith(box); else body.appendChild(box);
  }
  U.onComments = function (list) {
    comments = list || [];
    if (openId && !$("#postModal").hidden && !$("#postBody").querySelector("textarea")) {
      const p = latest.find(x => x.id === openId);
      const focused = document.activeElement && document.activeElement.closest(".talk-form");
      if (p && p.type === "image") {
        const keep = focused ? document.activeElement.value : null;
        drawTalk(p, $("#postBody"));
        if (focused) { const i = $("#postBody .talk-form input"); if (i) { i.value = keep || ""; i.focus(); } }
      }
    }
  };
  function drawEdit(p, body) {
    body.appendChild(el("h3", "", "編輯投稿"));
    let newImage = "";
    if (p.type === "image") {
      const lab = el("label", "drop");
      const inp = el("input"); inp.type = "file"; inp.accept = "image/*";
      const pv = el("img"); pv.src = p.image; pv.alt = ""; TC.img.markPixel(pv);
      const tx = el("span", "drop-text", "點擊可以換一張");
      lab.append(inp, pv, tx);
      body.appendChild(lab);
      inp.addEventListener("change", async () => { if (inp.files[0]) newImage = (await takeFile(inp.files[0], pv, tx)) || newImage; });
    }
    const f = el("label", "field", p.type === "image" ? "圖片說明" : "留言內容");
    const ta = el("textarea"); ta.maxLength = TC.config.maxTextLength; ta.value = p.text || "";
    f.appendChild(ta);
    body.appendChild(f);
    const err = el("p", "err"); body.appendChild(err);
    const act = el("div", "pd-actions");
    const save = el("button", "btn", "儲存"); save.type = "button";
    const cancel = el("button", "btn ghost", "取消"); cancel.type = "button";
    act.append(save, cancel); body.appendChild(act);
    cancel.addEventListener("click", () => drawPost(p, "view"));
    save.addEventListener("click", async () => {
      save.disabled = true; err.textContent = "";
      try {
        await D.updatePost(p.id, { text: ta.value, image: newImage });
        U.toast("已更新，所有人的畫面都會同步");
        const fresh = (latest || []).find(x => x.id === p.id);
        drawPost(fresh || p, "view");
      } catch (e) { err.textContent = errText(e); save.disabled = false; }
    });
    setTimeout(() => ta.focus(), 30);
  }

  /* ---------- 我的紀錄 ---------- */
  let latest = [], logs = [];
  const actionName = { register: "註冊", login: "登入", logout: "登出", create: "投稿", update: "編輯", delete: "刪除", comment: "交流", message: "私訊" };
  function renderMine() {
    const ul = $("#myPosts");
    ul.textContent = "";
    const mine = D.user ? latest.filter(p => p.mine) : [];
    $("#myCount").textContent = mine.length;
    if (!mine.length) ul.appendChild(el("li", "empty", "還沒有投稿，滑到最下面試試看吧！"));
    mine.forEach(p => {
      const li = el("li");
      let th;
      if (p.type === "image") { th = el("img", "th"); th.src = p.image; th.alt = ""; }
      else th = el("span", "th", "留言");
      const info = el("div");
      info.appendChild(el("div", "tx", p.text || "（沒有說明）"));
      info.appendChild(el("div", "when", ago(p.createdAt)));
      const row = el("div", "row");
      const view = el("button", "btn ghost", "查看 / 編輯"); view.type = "button";
      row.appendChild(view);
      info.appendChild(row);
      li.append(th, info);
      view.addEventListener("click", () => U.openPost(p));
      ul.appendChild(li);
    });
    const lg = $("#myLogs");
    lg.textContent = "";
    if (!logs.length) lg.appendChild(el("li", "empty", "目前沒有紀錄"));
    logs.forEach(l => {
      const li = el("li");
      li.appendChild(el("span", "", `${actionName[l.action] || l.action}・${l.detail || ""}`));
      li.appendChild(el("time", "", ago(l.at)));
      lg.appendChild(li);
    });
  }

  /* ---------- 即時資料進來時 ---------- */
  let known = null, ownPending = false;
  U.onPosts = function (posts) {
    latest = posts || [];
    if (known) {
      const fresh = latest.filter(p => !known.has(p.id));
      fresh.forEach(p => {
        const mine = !!(D.user && p.mine);
        if (!mine) U.toast(`即時更新：有人剛剛掛上了一則新${p.type === "image" ? "圖片" : "留言"}`, "live-new");
      });
    }
    known = new Set(latest.map(p => p.id));
    ownPending = false;
    renderMine();
    // 詳情視窗開著時，內容被別人（或自己在別的分頁）改了就同步
    if (openId && !$("#postModal").hidden && !$("#postBody").querySelector("textarea")) {
      const p = latest.find(x => x.id === openId);
      if (p) drawPost(p, "view");
      else if (!openPriv) { closeModal($("#postModal")); U.toast("這則投稿已被刪除"); }
    }
  };
  U.onLogs = function (l) { logs = l || []; renderMine(); };
  /* ---------- 私訊進來 ---------- */
  let knownMsg = null;
  U.onMessages = function (list) {
    const me = D.user;
    if (knownMsg && me) {
      (list || []).filter(m => m.to === me.uid && !knownMsg.has(m.id)).forEach(m => U.toast(`🔒 收到「${m.author}」寄給你的私訊`, "live-new"));
    }
    knownMsg = new Set((list || []).map(m => m.id));
  };

  /* ---------- 星空 ---------- */
  function stars() {
    const cv = $("#stars"), ctx = cv.getContext("2d");
    let list = [], w = 0, h = 0, dpr = 1;
    function size() {
      dpr = Math.min(2, devicePixelRatio || 1);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      const n = Math.round(w * h / 6500);
      const cols = ["#ffffff", "#ffffff", "#19f0ff", "#ff2bd6", "#f7ff3c"];
      list = Array.from({ length: n }, () => ({ x: Math.round(Math.random() * w / 2) * 2, y: Math.round(Math.random() * h * 0.92 / 2) * 2, r: Math.random() < 0.15 ? 4 : 2, p: Math.random() * 6.28, s: Math.random() * 1.5 + 0.5, c: cols[Math.floor(Math.random() * cols.length)] }));
      draw(0);
    }
    function draw(t) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (const s of list) {
        // 亮度只分 4 階，閃爍起來像 8-bit
        const a = 0.25 + 0.25 * Math.round(3 * Math.abs(Math.sin(s.p + t * 0.001 * s.s)));
        ctx.globalAlpha = a; ctx.fillStyle = s.c;
        ctx.fillRect(s.x, s.y, s.r, s.r);
        if (s.r > 2) { ctx.fillRect(s.x - 4, s.y + 1, 12, 2); ctx.fillRect(s.x + 1, s.y - 4, 2, 12); }
      }
    }
    size();
    addEventListener("resize", size);
    if (!reduce) {
      let lastT = 0;
      const loop = t => { if (t - lastT > 50) { draw(t); lastT = t; } requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  }

  /* ---------- 資料雨（落下的 0 / 1 位元） ---------- */
  function bits() {
    if (reduce) return;
    const box = $("#bits");
    const n = innerWidth < 600 ? 10 : 20;
    for (let i = 0; i < n; i++) {
      const b = el("span", "bit" + (i % 3 === 1 ? " m" : i % 7 === 0 ? " y" : ""));
      b.textContent = Array.from({ length: 3 + (i % 4) }, () => (Math.random() < 0.5 ? "0" : "1")).join("\n");
      b.style.whiteSpace = "pre";
      const dur = 7 + Math.random() * 9;
      b.style.left = Math.round(Math.random() * 100) + "vw";
      b.style.animationDuration = dur + "s";
      b.style.animationDelay = -Math.random() * dur + "s";
      box.appendChild(b);
    }
  }

  /* ---------- 頂部頁籤：目前在哪一頁 ---------- */
  function pageNav() {
    const links = [...document.querySelectorAll(".pages a")];
    const update = () => {
      const y = innerHeight * 0.4;
      let cur = "corridor";
      ["submit", "places", "board"].forEach(id => { if (document.getElementById(id).getBoundingClientRect().top < y) cur = id; });
      links.forEach(a => a.classList.toggle("on", a.dataset.go === cur));
    };
    addEventListener("scroll", update, { passive: true });
    update();
  }

  U.setLive = function () {
    const chip = $("#liveChip"), txt = $("#liveText");
    chip.className = "live on"; txt.textContent = "即時連線中";
    chip.title = "資料來自本站伺服器（MongoDB），所有人的畫面會即時同步";
    D.on("status", st => {
      if (st === "online") { chip.className = "live on"; txt.textContent = "即時連線中"; }
      else if (st) { chip.className = "live demo"; txt.textContent = st === "offline" ? "無法連線" : "重新連線中"; }
    });
  };

  U.init = function () {
    stars();
    bits();
    pageNav();
    bindAuth();
    bindForm();
    TC.meta.init();
    $("#btnRecords").addEventListener("click", () => { renderMine(); $("#drawer").hidden = false; $("#drawerClose").focus(); });
    $("#drawerClose").addEventListener("click", () => { $("#drawer").hidden = true; });
    $("#btnSimulate").addEventListener("click", () => D.simulateVisitor().catch(e => U.toast(errText(e), "bad")));
    setPostType("image");
  };
})();
