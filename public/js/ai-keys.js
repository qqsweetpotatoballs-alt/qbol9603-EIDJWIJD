/*
 * AI 設定：使用者輸入自己的 API 金鑰，用自己的額度呼叫 AI
 *
 *  - 支援：Anthropic Claude、OpenAI、Google Gemini、OpenRouter
 *  - 金鑰只存在「這個瀏覽器」：預設存在 sessionStorage（關掉分頁就清除），勾選「記住」才存到 localStorage
 *  - 金鑰不會送到本站伺服器、不會寫進資料庫；瀏覽器直接連到使用者選的 AI 服務
 *  - 對外：TC.aiKeys.sampler() → 與 claude.use("sample") 相同用法的函式 (prompt, {images, signal, onText}) → {text}
 *          TC.aiKeys.open()    → 開啟設定視窗
 *          TC.aiKeys.active()  → 目前設定 {provider, model} 或 null
 */
window.TC = window.TC || {};

TC.aiKeys = (function () {
  const L = (en, zh) => (TC.L ? TC.L(en, zh) : zh);
  const STORE = "ps_ai_cfg_v1";

  /* ---------- 各家 AI 服務 ---------- */
  const PROVIDERS = {
    anthropic: {
      name: "Anthropic Claude",
      models: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"],
      keyHint: "sk-ant-…",
      where: ["Create a key in the Claude Developer Platform (Anthropic Console) → API keys.", "到 Claude 開發者平台（Anthropic Console）→ API Keys 建立金鑰。"],
      async call({ key, model, prompt, images, signal }) {
        const content = images.map(b => ({ type: "image", source: { type: "base64", media_type: b.type, data: b.data } }));
        content.push({ type: "text", text: prompt });
        const j = await post("https://api.anthropic.com/v1/messages", {
          "x-api-key": key, "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"      // Anthropic 允許瀏覽器直接呼叫時必須加的標頭
        }, { model, max_tokens: 1200, messages: [{ role: "user", content }] }, signal, "Anthropic");
        return (j.content || []).filter(c => c.type === "text").map(c => c.text).join("");
      }
    },
    openai: {
      name: "OpenAI",
      models: ["gpt-6.2-sol", "gpt-6-luna", "gpt-6.3-astra"],
      keyHint: "sk-…",
      where: ["Create a key on the OpenAI Platform → API keys.", "到 OpenAI Platform → API keys 建立金鑰。"],
      async call({ key, model, prompt, images, signal }) {
        const content = [{ type: "input_text", text: prompt }].concat(images.map(b => ({ type: "input_image", image_url: `data:${b.type};base64,${b.data}` })));
        const j = await post("https://api.openai.com/v1/responses", { Authorization: "Bearer " + key },
          { model, max_output_tokens: 1200, input: [{ role: "user", content }] }, signal, "OpenAI");
        if (typeof j.output_text === "string") return j.output_text;
        return (j.output || []).flatMap(o => o.content || []).filter(c => c.type === "output_text" || c.type === "text").map(c => c.text).join("");
      }
    },
    gemini: {
      name: "Google Gemini",
      models: ["gemini-3.8-flash", "gemini-3.5-flash-lite"],
      keyHint: "AIza…",
      where: ["Create a key in Google AI Studio → Get API key.", "到 Google AI Studio → Get API key 建立金鑰。"],
      async call({ key, model, prompt, images, signal }) {
        const parts = images.map(b => ({ inline_data: { mime_type: b.type, data: b.data } }));
        parts.push({ text: prompt });
        const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          { "x-goog-api-key": key }, { contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: 1200 } }, signal, "Gemini");
        return ((j.candidates || [])[0] || {}).content ? j.candidates[0].content.parts.map(p => p.text || "").join("") : "";
      }
    },
    openrouter: {
      name: "OpenRouter",
      models: ["openrouter/auto"],
      keyHint: "sk-or-…",
      where: ["Create a key at OpenRouter → Keys. One key works with many providers' models.", "到 OpenRouter → Keys 建立金鑰；一把金鑰可以用很多家的模型。"],
      async call({ key, model, prompt, images, signal }) {
        const content = [{ type: "text", text: prompt }].concat(images.map(b => ({ type: "image_url", image_url: { url: `data:${b.type};base64,${b.data}` } })));
        const j = await post("https://openrouter.ai/api/v1/chat/completions", { Authorization: "Bearer " + key, "X-Title": "PhotoShare" },
          { model, max_tokens: 1200, messages: [{ role: "user", content }] }, signal, "OpenRouter");
        const c = ((j.choices || [])[0] || {}).message || {};
        return typeof c.content === "string" ? c.content : (c.content || []).map(x => x.text || "").join("");
      }
    }
  };

  /* ---------- 共用：送出請求、整理錯誤訊息 ---------- */
  async function post(url, headers, body, signal, who) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90000);
    if (signal) signal.addEventListener("abort", () => ctrl.abort(), { once: true });
    let res;
    try {
      res = await fetch(url, { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, headers), body: JSON.stringify(body), signal: ctrl.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    } catch (e) {
      clearTimeout(timer);
      if (signal && signal.aborted) { const a = new Error("aborted"); a.name = "AbortError"; throw a; }
      throw err(L(`Couldn't reach ${who}. Check your connection, or that this service accepts requests from a browser.`, `無法連線到 ${who}。請檢查網路，或這家服務是否允許從瀏覽器直接呼叫。`), "network");
    }
    clearTimeout(timer);
    let j = null; try { j = await res.json(); } catch (e) {}
    if (!res.ok) {
      const msg = j && ((j.error && (j.error.message || j.error)) || j.message);
      if (res.status === 401 || res.status === 403) throw err(L(`${who} rejected the key. Please check it.`, `${who} 拒絕了這把金鑰，請確認金鑰是否正確。`), "bad_key");
      if (res.status === 402) throw err(L(`${who}: not enough credit on this key.`, `${who}：這把金鑰的額度不足。`), "no_credit");
      if (res.status === 429) throw err(L(`${who}: rate limit or quota reached. Try again later.`, `${who}：使用次數或額度暫時用完了，請稍後再試。`), "rate_limited");
      if (res.status === 404) throw err(L(`${who}: model not found. Check the model name.`, `${who}：找不到這個模型，請確認模型名稱。`), "bad_model");
      throw err(`${who}：${typeof msg === "string" ? msg.slice(0, 160) : res.status}`, "api");
    }
    return j || {};
  }
  function err(message, code) { const e = new Error(message); e.userMessage = message; e.code = code; return e; }
  function blobToB64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve({ type: blob.type || "image/jpeg", data: String(r.result).split(",")[1] });
      r.onerror = () => reject(new Error("讀取圖片失敗"));
      r.readAsDataURL(blob);
    });
  }

  /* ---------- 儲存：只在這個瀏覽器 ---------- */
  function read() {
    for (const s of [safe(() => localStorage), safe(() => sessionStorage)]) {
      if (!s) continue;
      try { const v = JSON.parse(s.getItem(STORE) || "null"); if (v && PROVIDERS[v.provider] && v.key) return Object.assign(v, { remember: s === safe(() => localStorage) }); } catch (e) {}
    }
    return null;
  }
  function write(cfg) {
    const ls = safe(() => localStorage), ss = safe(() => sessionStorage);
    try { ls && ls.removeItem(STORE); ss && ss.removeItem(STORE); } catch (e) {}
    if (!cfg) return;
    const target = cfg.remember ? ls : ss;
    try { target && target.setItem(STORE, JSON.stringify({ provider: cfg.provider, model: cfg.model, key: cfg.key })); } catch (e) {}
  }
  function safe(f) { try { return f(); } catch (e) { return null; } }

  const listeners = new Set();
  const changed = () => listeners.forEach(f => { try { f(active()); } catch (e) {} });
  function active() { const c = read(); return c ? { provider: c.provider, model: c.model, name: PROVIDERS[c.provider].name } : null; }

  /** 與 claude.use("sample") 相同用法：s(prompt, {images:[Blob], signal, onText}) → {text} */
  function sampler() {
    const cfg = read();
    if (!cfg) return null;
    const p = PROVIDERS[cfg.provider];
    const fn = async (prompt, opts = {}) => {
      const images = await Promise.all((opts.images || []).slice(0, 2).map(blobToB64));
      const text = await p.call({ key: cfg.key, model: cfg.model || p.models[0], prompt, images, signal: opts.signal });
      if (opts.onText) { try { opts.onText({ text }); } catch (e) {} }
      return { text };
    };
    fn.provider = p.name;
    return fn;
  }

  /* ---------- 設定視窗 ---------- */
  let box = null;
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function build() {
    box = el("div", "aik"); box.hidden = true;
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    const card = el("div", "aik-card");
    const x = el("button", "aik-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close");
    const kick = el("p", "aik-kick");
    const h = el("h2", "aik-title");
    const lead = el("p", "aik-lead");
    const f = el("form", "aik-form"); f.noValidate = true;
    const lab = (t, input) => { const l = el("label", "aik-fld"); l.append(el("span", "", t), input); return l; };
    const sel = el("select"); sel.id = "aikProvider";
    Object.entries(PROVIDERS).forEach(([k, p]) => { const o = el("option", "", p.name); o.value = k; sel.appendChild(o); });
    const model = el("input"); model.id = "aikModel"; model.setAttribute("list", "aikModels"); model.autocomplete = "off"; model.spellcheck = false; model.maxLength = 80;
    const dl = el("datalist"); dl.id = "aikModels";
    const key = el("input"); key.id = "aikKey"; key.type = "password"; key.autocomplete = "off"; key.spellcheck = false; key.maxLength = 300;
    const where = el("p", "aik-where");
    const rem = el("label", "aik-chk"); const remIn = el("input"); remIn.type = "checkbox"; remIn.id = "aikRemember"; const remT = el("span"); rem.append(remIn, remT);
    const note = el("ul", "aik-note");
    const msg = el("p", "aik-msg"); msg.setAttribute("aria-live", "polite");
    const row = el("div", "aik-row");
    const bTest = el("button", "aik-btn line"); bTest.type = "button";
    const bClear = el("button", "aik-btn line"); bClear.type = "button";
    const bSave = el("button", "aik-btn solid"); bSave.type = "submit";
    row.append(bClear, bTest, bSave);
    const lP = lab("", sel), lM = lab("", model), lK = lab("", key);
    f.append(lP, lM, dl, lK, where, rem, note, msg, row);
    card.append(x, kick, h, lead, f);
    box.appendChild(card);
    document.body.appendChild(box);

    const texts = () => {
      kick.textContent = L("AI settings", "AI 設定");
      h.textContent = L("Use your own API key", "使用自己的 API 金鑰");
      lead.textContent = L("AI auto-fill, “How was this shot?” and Echo notes run on the AI service you choose, billed to your own account. Without a key, the site makes a rough offline estimate.",
        "AI 一鍵填寫、解析拍法、回聲短文會用你選的 AI 服務運算，費用算在你自己的帳號。沒有設定金鑰時，網站改用粗略的離線推測。");
      lP.firstChild.textContent = L("Service", "AI 服務");
      lM.firstChild.textContent = L("Model (pick or type)", "模型（可選擇或自行輸入）");
      lK.firstChild.textContent = L("API key", "API 金鑰");
      remT.textContent = L("Remember on this device (otherwise cleared when you close this tab)", "記住在這台裝置（不勾選：關閉分頁就清除）");
      note.textContent = "";
      [L("Your key stays in this browser only. It is never sent to the PhotoShare server or stored in our database.", "金鑰只存在這個瀏覽器，不會送到本站伺服器，也不會存進資料庫。"),
       L("The photo, your hint and the photo data (GPS rounded to about 1 km) are sent directly to the service you choose.", "照片、你寫的提示與照片資料（GPS 只保留到約 1 公里）會直接送到你選的 AI 服務。"),
       L("Use a key with a spending limit, and don't save it on a shared computer.", "建議使用有設定花費上限的金鑰；共用電腦上不要勾選「記住」。")]
        .forEach(t => note.appendChild(el("li", "", t)));
      bTest.textContent = L("Test", "測試連線");
      bClear.textContent = L("Remove key", "清除金鑰");
      bSave.textContent = L("Save", "儲存");
      x.setAttribute("aria-label", L("Close", "關閉"));
    };
    const syncProvider = keepModel => {
      const p = PROVIDERS[sel.value];
      dl.textContent = ""; p.models.forEach(m => { const o = el("option"); o.value = m; dl.appendChild(o); });
      if (!keepModel || !model.value) model.value = p.models[0];
      key.placeholder = p.keyHint;
      where.textContent = L(p.where[0], p.where[1]);
    };
    const say = (t, kind) => { msg.textContent = t || ""; msg.dataset.kind = kind || ""; };
    const current = () => ({ provider: sel.value, model: model.value.trim() || PROVIDERS[sel.value].models[0], key: key.value.trim(), remember: remIn.checked });

    sel.addEventListener("change", () => { syncProvider(false); say(""); });
    x.addEventListener("click", close);
    box.addEventListener("click", e => { if (e.target === box) close(); });
    box.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    bClear.addEventListener("click", () => { write(null); key.value = ""; say(L("Key removed from this browser.", "已從這個瀏覽器清除金鑰。"), "ok"); changed(); });
    bTest.addEventListener("click", async () => {
      const c = current();
      if (!c.key) { say(L("Enter a key first.", "請先輸入金鑰。"), "bad"); return; }
      bTest.disabled = true; say(L("Testing…", "測試中…"));
      try {
        const t = await PROVIDERS[c.provider].call({ key: c.key, model: c.model, prompt: "Reply with the single word: OK", images: [] });
        say(L(`Connected ✓ (${PROVIDERS[c.provider].name} replied: ${String(t).trim().slice(0, 20) || "…"})`, `連線成功 ✓（${PROVIDERS[c.provider].name} 回覆：${String(t).trim().slice(0, 20) || "…"}）`), "ok");
      } catch (e) { say(e.userMessage || e.message, "bad"); }
      bTest.disabled = false;
    });
    f.addEventListener("submit", e => {
      e.preventDefault();
      const c = current();
      if (!c.key) { say(L("Enter a key first.", "請先輸入金鑰。"), "bad"); return; }
      if (!/^[\x21-\x7e]{8,300}$/.test(c.key)) { say(L("That doesn't look like an API key.", "這看起來不像 API 金鑰，請再確認。"), "bad"); return; }
      write(c);
      say(L(`Saved. AI now runs on ${PROVIDERS[c.provider].name}.`, `已儲存，AI 會使用 ${PROVIDERS[c.provider].name}。`), "ok");
      changed();
      setTimeout(close, 700);
    });
    box._fill = () => {
      texts();
      const c = read();
      sel.value = c ? c.provider : "anthropic";
      model.value = c ? c.model : "";
      syncProvider(true);
      key.value = c ? c.key : "";
      remIn.checked = !!(c && c.remember);
      say(c ? L(`In use: ${PROVIDERS[c.provider].name} · ${c.model}`, `使用中：${PROVIDERS[c.provider].name} · ${c.model}`) : L("No key set — using the offline estimate.", "尚未設定金鑰，目前使用離線推測。"), c ? "ok" : "");
    };
  }
  let lastFocus = null;
  function open() {
    if (!box) build();
    lastFocus = document.activeElement;
    box._fill();
    box.hidden = false;
    setTimeout(() => { const k = box.querySelector("#aikKey"); (k.value ? box.querySelector("#aikProvider") : k).focus(); }, 30);
  }
  function close() { if (!box) return; box.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }

  /* ---------- 入口按鈕：AI 一鍵填寫旁邊、右下選單（PhotoShare） ---------- */
  function badgeText() { const a = active(); return a ? L(`AI: ${a.name}`, `AI：${a.name}`) : L("AI key", "AI 金鑰"); }
  function mount() {
    document.querySelectorAll(".ai-btns").forEach(row => {
      if (row.querySelector(".aik-open")) return;
      const b = el("button", "btn sm aik-open " + (document.getElementById("dock") ? "line" : "ghost")); b.type = "button";
      b.addEventListener("click", open);
      row.appendChild(b);
    });
    const dock = document.getElementById("dockList");
    if (dock && !dock.querySelector(".aik-dock")) {
      const li = el("li", "sep aik-dock"); const a = el("a"); a.href = "#ai-settings";
      a.append(el("i", "", "✦"), el("span"));
      a.addEventListener("click", e => { e.preventDefault(); open(); });
      li.appendChild(a);
      dock.insertBefore(li, dock.querySelector("li.sep") || null);
    }
    refresh();
  }
  function refresh() {
    document.querySelectorAll(".aik-open").forEach(b => { b.textContent = "🔑 " + badgeText(); b.classList.toggle("on", !!active()); });
    document.querySelectorAll(".aik-dock span").forEach(s => { s.textContent = L("AI settings", "AI 設定"); });
  }
  listeners.add(refresh);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  // 切換語言後更新按鈕文字
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-lang]")) setTimeout(refresh, 50); });

  return { PROVIDERS, sampler, active, open, close, onChange: f => (listeners.add(f), () => listeners.delete(f)), refresh };
})();
