/*
 * AI 助手：讀照片 + 使用者的一句提示，幫忙填寫拍攝資訊、解析構圖、整理同地點的時光對照。
 *
 *  - 使用者在「AI 設定」填了自己的 API 金鑰：用他選的 AI 服務（Claude / OpenAI / Gemini / OpenRouter），費用算在他自己的帳號（js/ai-keys.js）
 *  - 在 Claude 的 artifact 裡：透過 claude.use("sample") 請 Claude 看照片（需要使用者第一次同意）
 *  - 都沒有：改用「離線推測」——只看 EXIF、圖片亮度與比例，結果比較粗略
 *
 * 所有 AI 的結果都只是「建議」，使用者可以全部修改；顯示時一律用 textContent。
 */
window.TC = window.TC || {};

TC.ai = (function () {
  let samplePromise = null;
  let limits = null;

  /** 取得可以呼叫的 AI：優先用使用者自己的金鑰，其次是 Claude 環境；都沒有就回傳 null（最多等 8 秒，不讓畫面卡住） */
  function getSample() {
    const own = TC.aiKeys && TC.aiKeys.sampler();
    if (own) { limits = { images: true }; return Promise.resolve(own); }
    if (samplePromise) return samplePromise;
    samplePromise = (async () => {
      if (!window.claude || typeof window.claude.use !== "function") return null;
      const s = await Promise.race([
        window.claude.use("sample").catch(() => null),
        new Promise(r => setTimeout(() => r(null), 8000))
      ]);
      if (s && typeof s.limits === "function") { try { limits = await s.limits(); } catch (e) { limits = null; } }
      return s || null;
    })();
    return samplePromise;
  }

  if (TC.aiKeys) TC.aiKeys.onChange(() => { samplePromise = null; limits = null; });

  async function status() {
    const s = await getSample();
    return { online: !!s, images: !!(s && limits && limits.images) };
  }

  /* ---------- 圖片準備 ---------- */
  function loadImg(src) {
    return new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("無法讀取這張圖片"));
      i.src = src;
    });
  }
  /** 轉成給 AI 看的 JPEG（最長邊 1024），同時算出簡單的影像特徵給離線推測用 */
  async function prepare(src) {
    const img = await loadImg(src);
    const s = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * s)), h = Math.max(1, Math.round(img.naturalHeight * s));
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = img.naturalWidth > 320; // 像素圖放大時保持格子感
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    // 特徵：整體亮度、上下半部亮度、暖色比例、飽和度
    const sm = document.createElement("canvas"); sm.width = 48; sm.height = 36;
    const sctx = sm.getContext("2d"); sctx.drawImage(img, 0, 0, 48, 36);
    const d = sctx.getImageData(0, 0, 48, 36).data;
    let sum = 0, top = 0, bottom = 0, warm = 0, sat = 0;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const l = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      sum += l;
      if (p < 48 * 18) top += l; else bottom += l;
      if (r > b + 30 && r > 120) warm++;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      sat += mx ? (mx - mn) / mx : 0;
    }
    const n = d.length / 4;
    const feat = {
      w: img.naturalWidth, h: img.naturalHeight,
      light: sum / n, top: top / (n / 2), bottom: bottom / (n / 2), warm: warm / n, sat: sat / n
    };
    return { blob, feat };
  }

  /* ---------- 解析 JSON（AI 偶爾會包一層 ```json） ---------- */
  function parseJSON(text) {
    if (!text) return null;
    const t = text.replace(/```json|```/g, "");
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
  }
  const arr = v => (Array.isArray(v) ? v : typeof v === "string" && v ? v.split(/[、,，/]/) : [])
    .map(x => String(x).trim()).filter(Boolean).slice(0, 5);
  const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n || 60) : "");
  const pct = v => { const x = Number(v); return isFinite(x) ? Math.max(0, Math.min(100, Math.round(x <= 1 ? x * 100 : x))) : 0; };

  /* ---------- 1) 一鍵填寫 ---------- */
  const EN = () => TC.lang === "en";
  // 送給 AI 的 GPS 只保留到小數點後 2 位（約 1 公里），足夠判斷地點又不會精確到住址
  function roughGps(exif) {
    if (!exif.gps) return exif;
    const r = v => Math.round(Number(v) * 100) / 100;
    return Object.assign({}, exif, { gps: { lat: r(exif.gps.lat), lng: r(exif.gps.lng) } });
  }
  function fillPrompt(exif, hint, near) {
    return [
      "你是攝影社群網站「時光迴廊 / PhotoShare」的 AI 助手。請看這張照片，並參考相機寫在檔案裡的資料（EXIF）與使用者的提示，",
      EN() ? "幫使用者填寫照片資訊。所有文字欄位（地點、角度、構圖、手法、類別、說明、建議）都用英文（English）寫，takenAt 格式不變。不知道的欄位留空字串或空陣列，不要亂編；"
           : "幫使用者填寫照片資訊。全部用繁體中文（台灣用語）。不知道的欄位留空字串或空陣列，不要亂編；",
      "地點只在有 GPS、使用者提示或畫面有明確地標時才填，並盡量寫到「縣市 · 區域或景點」。",
      "",
      "EXIF：" + JSON.stringify(roughGps(exif || {})),
      "使用者提示：" + (hint ? JSON.stringify(hint) : "（沒有）"),
      near ? "附近 800 公尺內已有其他人標記的地點：「" + near + "」。如果是同一處，地點請直接沿用這個名稱。" : "",
      "",
      "只回傳一個 JSON 物件，格式：",
      "{",
      '  "takenAt": "YYYY-MM-DDTHH:mm（EXIF 有就照抄；沒有但提示裡有日期才填；否則空字串）",',
      '  "timeOfDay": "清晨/上午/中午/下午/傍晚/夜晚 之一，看光線判斷",',
      '  "place": "地點名稱",',
      '  "angle": "拍攝角度與景別，例如：平視 · 遠景 · 橫幅",',
      '  "composition": ["構圖，例如 三分法、引導線、對稱、框景、留白、前景襯托，最多 3 個"],',
      '  "techniques": ["拍攝手法，例如 逆光、剪影、長曝光、淺景深、低角度、高速快門，最多 3 個"],',
      '  "category": ["類別，例如 風景、夕陽、海邊、街景、人像、夜景，最多 3 個"],',
      '  "caption": "幫使用者寫一句 40 字內、溫暖的照片說明（用第一人稱，可以參考提示）",',
      '  "tip": "一句 40 字內的拍攝小建議，給想學這種拍法的人",',
      '  "confidence": {"place": 0-100, "angle": 0-100, "composition": 0-100, "techniques": 0-100, "category": 0-100}',
      "}"
    ].join("\n");
  }

  function offlineFill(feat, exif, hint) {
    const h = hint || "";
    const land = feat.w >= feat.h * 1.1, portrait = feat.h > feat.w * 1.1;
    const night = feat.light < 0.28;
    const golden = !night && feat.warm > 0.18;
    const backlit = feat.top > feat.bottom + 0.12;
    const cat = [];
    const kw = [["海", "海邊"], ["夕陽", "夕陽"], ["晚霞", "夕陽"], ["櫻", "花卉"], ["花", "花卉"], ["山", "山景"], ["街", "街景"], ["城市", "城市"], ["夜", "夜景"], ["教室", "校園"], ["學校", "校園"], ["貓", "動物"], ["狗", "動物"], ["雲", "天空"], ["星", "星空"], ["流星", "星空"], ["人", "人像"], ["鐵道", "鐵道"], ["平交道", "鐵道"]];
    kw.forEach(([k, v]) => { if (h.includes(k) && !cat.includes(v)) cat.push(v); });
    if (night && !cat.includes("夜景")) cat.push("夜景");
    if (golden && !cat.includes("夕陽")) cat.push("夕陽");
    if (!cat.length) cat.push("生活");
    const tech = [];
    if (backlit) tech.push("逆光");
    if (night) tech.push("高 ISO / 長曝光");
    if (golden) tech.push("黃金時刻光線");
    if (exif && exif.aperture && parseFloat(exif.aperture.slice(2)) <= 2.8) tech.push("淺景深");
    const place = (/(在|到|去)([^，。,\s]{2,10})/.exec(h) || [])[2] || "";
    return {
      takenAt: (exif && exif.takenAt) || "",
      timeOfDay: night ? "夜晚" : golden ? "傍晚" : feat.light > 0.6 ? "中午" : "白天",
      place,
      angle: [backlit ? "平視" : "平視", land ? "遠景" : "中景", land ? "橫幅" : portrait ? "直幅" : "方形"].join(" · "),
      composition: land ? ["三分法", "水平線構圖"] : ["置中構圖"],
      techniques: tech.slice(0, 3),
      category: cat.slice(0, 3),
      caption: h ? h.slice(0, 40) : "",
      tip: night ? "夜景可以靠在欄杆上穩住手機，或開夜景模式多停 2 秒。" : "試著把地平線放在畫面下 1/3，天空會更有份量。",
      confidence: { place: place ? 50 : 0, angle: 60, composition: 45, techniques: 40, category: 50 },
      offline: true
    };
  }

  function clean(r, exif) {
    if (r.offline && EN() && TC.tr) {
      ["composition", "techniques", "category"].forEach(k => { r[k] = (r[k] || []).map(TC.tr); });
      r.timeOfDay = TC.tr(r.timeOfDay); r.angle = TC.tr(r.angle);
      r.tip = r.tip && /夜景/.test(r.tip) ? "Rest your phone on a railing or use night mode and hold still for 2 seconds." : "Try placing the horizon on the lower third so the sky carries more weight.";
    }
    return {
      takenAt: str(r.takenAt, 16) || (exif && exif.takenAt) || "",
      timeOfDay: str(r.timeOfDay, 6),
      place: str(r.place, 40),
      angle: str(r.angle, 40),
      composition: arr(r.composition),
      techniques: arr(r.techniques),
      category: arr(r.category),
      caption: str(r.caption, 120),
      tip: str(r.tip, 160),
      confidence: {
        place: pct(r.confidence && r.confidence.place), angle: pct(r.confidence && r.confidence.angle),
        composition: pct(r.confidence && r.confidence.composition), techniques: pct(r.confidence && r.confidence.techniques),
        category: pct(r.confidence && r.confidence.category)
      },
      offline: !!r.offline
    };
  }

  /**
   * @param {{src:string, exif:object, hint:string, signal?:AbortSignal, onStep?:(s:string)=>void}} o
   */
  async function fill(o) {
    const step = o.onStep || (() => {});
    step("prepare");
    const { blob, feat } = await prepare(o.src);
    const exif = o.exif || {};
    const s = await getSample();
    if (!s || !(limits && limits.images)) {
      step("offline");
      await new Promise(r => setTimeout(r, 600));
      const r0 = clean(offlineFill(feat, exif, o.hint), exif);
      r0.fallbackReason = TC.L ? TC.L("No AI key is set (🔑 AI key), so this is an offline estimate from the photo data", "還沒有設定 AI 金鑰（🔑 AI 金鑰），先用照片資料和亮度做離線推測")
        : "還沒有設定 AI 金鑰，先用照片資料和亮度做離線推測";
      return r0;
    }
    step("vision");
    try {
      const res = await s(fillPrompt(exif, o.hint, o.near), { images: [blob], signal: o.signal, modelTier: "default" });
      const j = parseJSON(res && res.text);
      if (!j) throw new Error("AI 回傳的格式看不懂");
      step("done");
      return clean(j, exif);
    } catch (e) {
      if (e && e.name === "AbortError") throw e;
      if (e && e.code === "not_granted") { samplePromise = Promise.resolve(null); }
      console.warn("AI 失敗，改用離線推測", e);
      const r = clean(offlineFill(feat, exif, o.hint), exif);
      r.fallbackReason = (e && e.userMessage ? e.userMessage + " " : "") +
        (e && e.code === "rate_limited" ? (TC.L ? TC.L("Using the offline estimate for now", "先用離線推測") : "先用離線推測") : (TC.L ? TC.L("AI is unavailable, using the offline estimate", "AI 暫時無法使用，先用離線推測") : "AI 暫時無法使用，先用離線推測"));
      return r;
    }
  }

  /* ---------- 2) 構圖解析（給想學拍法的人） ---------- */
  async function explain(o) {
    const s = await getSample();
    const m = o.meta || {};
    if (!s) {
      const parts = [];
      if (m.composition && m.composition.length) parts.push("構圖：" + m.composition.join("、") + "。把主體放在格線交點，畫面會更穩。");
      if (m.techniques && m.techniques.length) parts.push("手法：" + m.techniques.join("、") + "。");
      if (m.spec) parts.push("參數：" + [m.spec.aperture, m.spec.shutter, m.spec.iso].filter(Boolean).join(" · "));
      return { text: parts.join("\n") || (EN() ? "No shooting details yet — ask the author in the discussion below." : "這張照片還沒有拍攝資訊，可以在下面留言請作者分享。"), offline: true };
    }
    const prompt = [
      EN() ? "你是攝影老師。請用英文（English），幫攝影社群的同學解析這張照片怎麼拍的。三段標題用 [Composition] [Light & technique] [Shoot something similar]，總長 130 個英文字內。" : "你是攝影老師。請用繁體中文（台灣用語），幫攝影社群的同學解析這張照片怎麼拍的。",
      "已知的拍攝資訊：" + JSON.stringify({ spec: m.spec, angle: m.angle, composition: m.composition, techniques: m.techniques, place: m.place, takenAt: m.takenAt }),
      "請分成三段，每段以標題開頭，總長 220 字內，不要用 Markdown 符號：",
      "【構圖】畫面怎麼分配、視線怎麼被引導。",
      "【光線與手法】用了什麼光、什麼技巧。",
      "【想拍出類似照片】3 個具體步驟（手機也能做到）。"
    ].join("\n");
    const opts = { signal: o.signal, onText: o.onText };
    if (limits && limits.images && o.src) {
      try { opts.images = [(await prepare(o.src)).blob]; } catch (e) {}
    }
    const res = await s(prompt, opts);
    return { text: (res && res.text) || "" };
  }

  /* ---------- 3) 同地點時光對照：AI 寫一段「共鳴」 ---------- */
  async function resonance(place, list, o) {
    const s = await getSample();
    const rows = list.map(p => ({ at: p.meta && p.meta.takenAt, tod: p.meta && p.meta.timeOfDay, text: p.text, tags: [].concat((p.meta && p.meta.category) || [], (p.meta && p.meta.techniques) || []) }));
    if (!s) {
      const ys = rows.map(r => (r.at || "").slice(0, 4)).filter(Boolean);
      const span = ys.length ? `從 ${Math.min(...ys)} 到 ${Math.max(...ys)} 年` : "在不同的日子";
      return { text: EN() ? `${rows.length} travellers have stood at ${place} ${ys.length ? "between " + Math.min(...ys) + " and " + Math.max(...ys) : "on different days"}. Some saw the sunset, some saw the lights of the night — next time you pass by, leave your moment here too.`
        : `${rows.length} 位旅人${span}來過「${place}」。同一片風景，有人看見夕陽，有人看見夜裡的燈——下次經過，也留下你的那一刻吧。`, offline: true };
    }
    const prompt = [
      "你是網站「時光迴廊」的說書人。以下是不同使用者在同一個地點、不同時間拍的照片紀錄。",
      EN() ? "請用英文（English）寫一段 70 個英文字內的短文：比較不同時間的風景差別（季節、光線、氣氛），" : "請用繁體中文寫一段 120 字內的短文：比較不同時間的風景差別（季節、光線、氣氛），",
      "點出大家之間的共鳴，最後用一句話邀請新的人也來拍。不要用 Markdown，不要編造紀錄裡沒有的細節。",
      "地點：" + place,
      "紀錄：" + JSON.stringify(rows)
    ].join("\n");
    const res = await s(prompt, { signal: o && o.signal, onText: o && o.onText });
    return { text: (res && res.text) || "" };
  }

  return { status, fill, explain, resonance, prepare, getSample };
})();
