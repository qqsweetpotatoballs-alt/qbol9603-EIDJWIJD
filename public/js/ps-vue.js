/*
 * PhotoShare — Vue 3 元件
 *   1. BoardList   ：留言板清單（圖片 / 留言 / 我的 / 給我的訊息 四種格狀模式）
 *   2. PlaceTabs   ：Echoes 的地點清單
 *
 * 資料流向：伺服器 MongoDB → /api（data-service.js 讀取，SSE 通知更新）→ ps-ui.js 篩選 → 這裡的 reactive 狀態 → Vue 重新繪製
 * 使用 Vue 的 runtime 版本，畫面用 render function（h）產生，不需要在瀏覽器編譯模板，所以 CSP 不必開 unsafe-eval。
 * Vue 檔案由自己的伺服器提供：/vendor/vue.runtime.global.prod.js
 */
window.TC = window.TC || {};

(function () {
  const Vue = window.Vue;
  if (!Vue) { console.warn("Vue 沒有載入，留言板與地點清單改用一般 JavaScript 繪製"); return; }
  const { createApp, h, shallowReactive } = Vue;

  /* ---------- 1. 留言板清單 ---------- */
  const boardState = shallowReactive({ items: [], ctx: null });

  function byline(p, ctx) {
    const me = ctx.me;
    if (!p.private) return ctx.anon(p);
    return p.to === (me && me.uid) ? ctx.L("from ", "來自 ") + p.author : ctx.L("to ", "寄給 ") + p.toName;
  }
  function noteCard(p, ctx) {
    const who = p.private
      ? (p.to === (ctx.me && ctx.me.uid) ? ctx.L("From ", "來自 ") + p.author : ctx.L("To ", "寄給 ") + p.toName)
      : ctx.anon(p);
    return h("button", { key: (p.private ? "m:" : "p:") + p.id, class: "gi note", type: "button", onClick: () => ctx.open(p) }, [
      h("q", null, TC.tr(p.text)),
      h("small", null, who + " · " + ctx.ago(p.createdAt))
    ]);
  }
  function photoCard(p, ctx) {
    const me = ctx.me, toMe = p.private && p.to === (me && me.uid);
    const place = ctx.placeOf(p);
    const ph = [h("div", { class: "ph-in" }, [h("img", { src: p.image, alt: p.text ? TC.tr(p.text) : "", loading: "lazy" })])];
    if (p.private) {
      ph.push(h("span", { class: "tag" + (toMe && !p.read ? " new" : "") },
        toMe ? (p.read ? ctx.L("Private", "私訊") : ctx.L("New · private", "新私訊")) : ctx.L("Sent", "已寄出")));
    }
    const cap = [
      h("b", null, place || (p.text ? TC.tr(p.text) : ctx.L("Untitled", "未命名"))),
      h("small", null, [ctx.whenOf(p), byline(p, ctx)].join(" · "))
    ];
    if (p.text && place) cap.push(h("p", null, TC.tr(p.text)));
    return h("button", { key: (p.private ? "m:" : "p:") + p.id, class: "gi", type: "button", onClick: () => ctx.open(p) }, [
      h("div", { class: "ph" }, ph),
      h("div", { class: "cap" }, cap)
    ]);
  }
  const BoardList = {
    name: "BoardList",
    render() {
      const ctx = boardState.ctx;
      if (!ctx) return null;
      return h("div", { class: "grid-cols" }, boardState.items.map(p => (p.type === "image" ? photoCard(p, ctx) : noteCard(p, ctx))));
    }
  };

  /* ---------- 2. Echoes 地點清單 ---------- */
  // 「臺南市 · 安平」→ 大字「安平」、小字「臺南市」；只公開縣市的組 → 大字「臺南市」
  function tabLabel(g) {
    const parts = TC.tr(g.name).split(/\s*[·・,]\s*/).filter(Boolean);
    return parts.length > 1 ? { name: parts.slice(1).join(" · "), city: parts[0] } : { name: parts[0] || "", city: "" };
  }
  TC.echoTabLabel = tabLabel;
  const placeState = shallowReactive({ groups: [], active: "", ctx: null });
  const PlaceTabs = {
    name: "PlaceTabs",
    render() {
      const ctx = placeState.ctx;
      if (!ctx) return null;
      return placeState.groups.map(g => h("button", {
        key: g.key, type: "button", class: { on: g.key === placeState.active },
        "aria-pressed": g.key === placeState.active ? "true" : "false",
        onClick: () => ctx.pick(g)
      }, [
        h("b", null, tabLabel(g).name),
        h("small", null, [tabLabel(g).city, ctx.L(`${g.posts.length} moment${g.posts.length > 1 ? "s" : ""}`, `${g.posts.length} 個時刻`)].filter(Boolean).join(" · "))
      ]));
    }
  };

  /* ---------- 掛載（第一次使用時） ---------- */
  let boardApp = null, placeApp = null;
  TC.vue = {
    version: Vue.version,
    board: {
      set(items, ctx) {
        boardState.ctx = ctx;
        boardState.items = items.slice();
        if (!boardApp) { boardApp = createApp(BoardList); boardApp.mount("#grid"); }
      }
    },
    places: {
      set(groups, active, ctx) {
        placeState.ctx = ctx;
        placeState.active = active;
        placeState.groups = groups.slice();
        if (!placeApp) { placeApp = createApp(PlaceTabs); placeApp.mount("#placeTabs"); }
      }
    }
  };
})();
