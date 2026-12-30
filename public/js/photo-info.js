/*
 * 照片資訊視窗（PHOTO_INFO.EXE）
 *  - TC.meta.fill({src, exif, hint, base})：顯示「AI 分析中」→ 把結果填進表單 → 使用者修改後按「套用」
 *  - TC.meta.edit({src, meta, caption})：直接打開表單手動填寫 / 修改
 *  兩個都回傳 Promise<{meta, caption} | null>（null = 取消）
 *
 * 欄位：日期時間、時段、地點、規格（相機、焦距、光圈、快門、ISO）、拍攝角度、攝影構圖、拍攝手法、類別
 * 每個欄位旁邊有來源標記：EXIF / GPS / AI xx% / 手動
 */
window.TC = window.TC || {};

TC.meta = (function () {
  const $ = s => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let resolver = null, ctrl = null, ctx = null;
  const chips = {};          // key → Set
  let sources = {}, conf = {};

  /* ---------- 標籤輸入 ---------- */
  function drawChips(box) {
    const key = box.dataset.key;
    const set = chips[key] || (chips[key] = new Set());
    box.textContent = "";
    set.forEach(v => {
      const c = el("button", "chip on", v); c.type = "button"; c.setAttribute("aria-label", "移除 " + v);
      c.addEventListener("click", () => { set.delete(v); touch(key); drawChips(box); });
      c.textContent = TC.tr(v);
      box.appendChild(c);
    });
    const add = el("input", "add"); add.placeholder = set.size ? "＋" : TC.L("Type and press Enter", "輸入後按 Enter"); add.maxLength = 16;
    add.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        const v = add.value.trim().replace(/,$/, "");
        if (v && set.size < 6) { set.add(v); touch(key); drawChips(box); box.querySelector(".add").focus(); }
      } else if (e.key === "Backspace" && !add.value && set.size) {
        set.delete([...set].pop()); touch(key); drawChips(box); box.querySelector(".add").focus();
      }
    });
    box.appendChild(add);
    (TC.lang === "en" && box.dataset.suggestEn ? box.dataset.suggestEn : box.dataset.suggest || "").split(",").filter(v => v && !set.has(v)).slice(0, 5).forEach(v => {
      const s = el("button", "chip sugg", v); s.type = "button";
      s.addEventListener("click", () => { if (set.size < 6) { set.add(v); touch(key); drawChips(box); } });
      box.appendChild(s);
    });
  }
  function touch(key) { sources[key] = "user"; drawSources(); }

  function drawSources() {
    document.querySelectorAll("#metaForm .src").forEach(i => {
      const k = i.dataset.src, s = sources[k];
      i.className = "src" + (s ? " " + s : "");
      i.textContent = !s ? "" : s === "exif" ? "EXIF" : s === "gps" ? "GPS" : s === "user" ? TC.L("Manual", "手動") : s === "off" ? TC.L("Guess", "推測") : "AI" + (conf[k] ? " " + conf[k] + "%" : "");
    });
  }

  /* ---------- 表單填值 / 讀值 ---------- */
  const F = {
    takenAt: "#mfTime", timeOfDay: "#mfTod", place: "#mfPlace", angle: "#mfAngle",
    camera: "#mfCamera", focal: "#mfFocal", aperture: "#mfAperture", shutter: "#mfShutter", iso: "#mfIso"
  };
  function setForm(m, caption) {
    m = m || {};
    const sp = m.spec || {};
    $(F.takenAt).value = m.takenAt || "";
    const tod = $(F.timeOfDay);
    tod.value = m.timeOfDay || "";
    if (m.timeOfDay && tod.value !== m.timeOfDay) {
      const o = [...tod.options].find(o => o.dataset.en && o.dataset.en.toLowerCase() === String(m.timeOfDay).toLowerCase());
      tod.value = o ? o.value : "";
    }
    $(F.place).value = m.place || "";
    $(F.angle).value = m.angle || "";
    ["camera", "focal", "aperture", "shutter", "iso"].forEach(k => { $(F[k]).value = sp[k] || ""; });
    ["composition", "techniques", "category"].forEach(k => { chips[k] = new Set(m[k] || []); });
    document.querySelectorAll("#metaForm .chips-in").forEach(drawChips);
    $("#mfCaption").value = caption || "";
    $("#mfDetail").checked = !!m.placeDetail;
    drawSources();
  }
  function readForm() {
    const v = s => $(s).value.trim();
    let place = v(F.place);
    // 預設只公開縣市；勾選「公開詳細地點」才保留完整地點。GPS 不儲存。
    const placeDetail = $("#mfDetail").checked;
    const spec = {};
    ["camera", "focal", "aperture", "shutter", "iso"].forEach(k => { if (v(F[k])) spec[k] = v(F[k]); });
    const t = v(F.takenAt);
    return {
      meta: {
        takenAt: t ? t.slice(0, 16) : "", timeOfDay: v(F.timeOfDay), place, placeDetail,
        angle: v(F.angle), spec,
        composition: [...(chips.composition || [])], techniques: [...(chips.techniques || [])], category: [...(chips.category || [])],
        ai: Object.values(sources).some(s => s === "ai" || s === "off"), sources: { ...sources }
      },
      caption: $("#mfCaption").value.trim()
    };
  }

  /* ---------- 顯示 ---------- */
  function show(view) {
    $("#scanView").hidden = view !== "scan";
    $("#metaForm").hidden = view !== "form";
    const bar = $("#metaBar");
    bar.textContent = view === "scan" ? (bar.dataset.scan || "AI_ANALYZER.EXE") : (bar.dataset.form || "PHOTO_INFO.EXE");
  }
  function open() {
    const m = $("#metaModal");
    m.hidden = false;
  }
  function finish(value) {
    if (ctrl) { ctrl.abort(); ctrl = null; }
    $("#metaModal").hidden = true;
    const r = resolver; resolver = null;
    if (r) r(value);
  }

  const STEPS_ZH = [
    ["exif", "讀取照片資料（EXIF）"],
    ["gps", "解析 GPS → 地點"],
    ["vision", "AI 辨識畫面主體與光線"],
    ["comp", "判斷拍攝角度與構圖"],
    ["tech", "推測拍攝手法與類別"],
    ["caption", "幫你寫一句照片說明"]
  ];
  const STEPS_EN = [["exif", "Reading photo data (EXIF)"], ["gps", "Resolving GPS → place"], ["vision", "Recognising subject and light"],
    ["comp", "Judging angle and composition"], ["tech", "Inferring technique and category"], ["caption", "Drafting a caption"]];
  let STEPS = STEPS_ZH;
  function setStep(i) {
    const ol = $("#scanLog");
    [...ol.children].forEach((li, k) => { li.className = k < i ? "ok" : k === i ? "run" : ""; });
    $("#scanBar").style.width = Math.round(Math.min(i, STEPS.length) / STEPS.length * 100) + "%";
  }

  async function runAI() {
    show("scan");
    STEPS = TC.lang === "en" ? STEPS_EN : STEPS_ZH;
    const ol = $("#scanLog");
    ol.textContent = "";
    STEPS.forEach(([, t]) => ol.appendChild(el("li", "", t)));
    const img = $("#scanImg"); img.src = ctx.src; img.classList.remove("pixel"); TC.img.markPixel(img);
    const ex = ctx.exif || {};
    setStep(0);
    ctrl = new AbortController();
    const my = ctrl;
    let i = 0;
    const tick = setInterval(() => { if (i < STEPS.length - 1) setStep(++i); }, 650);
    try {
      const t0 = Date.now();
      const r = await TC.ai.fill({ src: ctx.src, exif: ex, hint: ctx.hint, near: ctx.near, signal: my.signal });
      // 讓掃描動畫至少跑完一輪
      await new Promise(res => setTimeout(res, Math.max(0, 2600 - (Date.now() - t0))));
      if (my.signal.aborted) return;
      clearInterval(tick);
      setStep(STEPS.length);
      await new Promise(res => setTimeout(res, 350));
      apply(r, ex);
    } catch (e) {
      clearInterval(tick);
      if (my.signal.aborted) return;
      show("form");
      const b = $("#aiBanner"); b.hidden = false; b.className = "ai-banner off";
      b.textContent = TC.L("The AI couldn't finish this time — fill it in yourself or press Re-analyse.", "AI 這次沒有成功，可以手動填寫或按「重新分析」。");
    }
  }

  function apply(r, ex) {
    const off = r.offline;
    const tag = off ? "off" : "ai";
    sources = {}; conf = r.confidence || {};
    const m = {
      takenAt: ex.takenAt || r.takenAt || "",
      timeOfDay: r.timeOfDay, place: r.place, angle: r.angle,
      composition: r.composition, techniques: r.techniques, category: r.category,
      spec: {
        camera: ex.camera || "", focal: ex.focal35 || ex.focal || "", aperture: ex.aperture || "",
        shutter: ex.shutter || "", iso: ex.iso || ""
      }
    };
    // 使用者先前手動改過的欄位不要被 AI 覆蓋
    const keep = ctx.base || {};
    const keepSrc = ctx.baseSources || {};
    Object.keys(keepSrc).forEach(k => { if (keepSrc[k] === "user" && keep[k] != null) m[k] = keep[k]; });
    if (ctx.near && (off || !m.place)) { m.place = ctx.near; conf.place = 95; }
    if (ex.takenAt) sources.takenAt = "exif"; else if (m.takenAt) sources.takenAt = tag;
    if (m.timeOfDay) sources.timeOfDay = tag;
    if (m.place) sources.place = ex.gps || ctx.near ? "gps" : tag;
    if (Object.values(m.spec).some(Boolean)) sources.spec = "exif";
    ["angle", "composition", "techniques", "category"].forEach(k => { if (m[k] && m[k].length) sources[k] = tag; });
    Object.keys(keepSrc).forEach(k => { if (keepSrc[k] === "user") sources[k] = "user"; });
    if (ex.gps) conf.place = Math.max(conf.place || 0, 93);
    setForm(m, ctx.caption || r.caption);
    if (!ctx.caption && r.caption) sources.caption = tag;
    const tip = $("#mfTip");
    tip.hidden = !r.tip; tip.textContent = r.tip || "";
    const b = $("#aiBanner");
    b.hidden = false;
    b.className = "ai-banner" + (off ? " off" : "");
    const filled = ["takenAt", "place", "spec", "angle", "composition", "techniques", "category"].filter(k => sources[k]).length;
    b.textContent = off
      ? TC.L(`${r.fallbackReason || "AI isn't connected, so this is an offline estimate from the photo data"}. ${filled} / 7 fields filled — please check them.`,
          (r.fallbackReason || "AI 沒有連上，先用照片資料和亮度做離線推測") + `，已填好 ${filled} / 7 項，請檢查一下。`)
      : TC.L(`AI filled ${filled} of 7 fields. Each label shows its source — everything stays editable.`, `✦ AI 已填好 ${filled} / 7 項。綠色是 AI 判斷、藍色是照片本身的資料，都可以直接修改。`);
    show("form");
  }

  /* ---------- 對外 ---------- */
  function begin(o) {
    if (resolver) finish(null);
    ctx = o;
    sources = { ...(o.baseSources || {}) }; conf = {};
    $("#metaImg").src = o.src; $("#metaImg").classList.remove("pixel"); TC.img.markPixel($("#metaImg"));
    $("#aiBanner").hidden = true; $("#mfTip").hidden = true;
    open();
    return new Promise(r => { resolver = r; });
  }
  function fill(o) {
    const p = begin(o);
    setForm(o.base || {}, o.caption);
    runAI();
    return p;
  }
  function edit(o) {
    const p = begin(o);
    show("form");
    setForm(o.meta || {}, o.caption);
    setTimeout(() => $("#mfTime").focus(), 40);
    return p;
  }

  function init() {
    $("#scanCancel").addEventListener("click", () => {
      if (ctrl) ctrl.abort();
      show("form");
      const b = $("#aiBanner"); b.hidden = false; b.className = "ai-banner off"; b.textContent = TC.L("AI analysis cancelled — you can fill it in yourself.", "已取消 AI 分析，可以手動填寫。");
    });
    $("#mfRedo").addEventListener("click", () => {
      const cur = readForm();
      ctx.base = cur.meta; ctx.baseSources = { ...sources }; ctx.caption = cur.caption && sources.caption === "user" ? cur.caption : "";
      runAI();
    });
    $("#metaForm").addEventListener("submit", e => { e.preventDefault(); finish(readForm()); });
    ["#mfTime", "#mfTod", "#mfPlace", "#mfAngle"].forEach(s => $(s).addEventListener("input", () => {
      const k = { "#mfTime": "takenAt", "#mfTod": "timeOfDay", "#mfPlace": "place", "#mfAngle": "angle" }[s];
      sources[k] = "user"; drawSources();
    }));
    ["#mfCamera", "#mfFocal", "#mfAperture", "#mfShutter", "#mfIso"].forEach(s => $(s).addEventListener("input", () => { sources.spec = "user"; drawSources(); }));
    $("#mfCaption").addEventListener("input", () => { sources.caption = "user"; });
    // 點 × 或背景、按 Esc 關掉時當作取消
    new MutationObserver(() => { if ($("#metaModal").hidden && resolver) finish(null); })
      .observe($("#metaModal"), { attributes: true, attributeFilter: ["hidden"] });
  }

  /** 投稿表單下方的摘要 */
  function summary(m) {
    const f = document.createDocumentFragment();
    if (!m) return f;
    if (m.ai) f.appendChild(el("span", "ai-tag", TC.L("AI-assisted", "✦ AI 輔助")));
    if (m.takenAt) f.appendChild(el("span", "", m.takenAt.replace("T", " ").replace(/-/g, "/")));
    if (m.place) f.appendChild(el("span", "", "@ " + TC.tr(m.place)));
    const sp = m.spec || {};
    const spec = [sp.aperture, sp.shutter, sp.iso].filter(Boolean).join(" ");
    if (spec) f.appendChild(el("span", "", spec));
    const n = (m.composition || []).length + (m.techniques || []).length + (m.category || []).length;
    if (n) f.appendChild(el("span", "", n + TC.L(" tags", " 個標籤")));
    return f;
  }

  return { init, fill, edit, summary };
})();
