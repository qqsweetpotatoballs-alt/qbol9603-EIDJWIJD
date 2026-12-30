/*
 * PhotoShare — GSAP 動畫層（GSAP 3 + ScrollTrigger + Observer）
 *   https://gsap.com/docs/v3/GSAP/
 *
 * 負責：
 *   1. 換頁過場：GSAP timeline 做 3D「空間轉換」（傾斜進入 / 橫向轉身 / 往前穿越）
 *   2. 進場動畫：每頁的標題、文字、卡片依序浮現（stagger）
 *   3. 滾輪 / 觸控切頁：GSAP Observer 外掛
 *   4. ScrollTrigger：
 *      - 留言板格狀模式、我的紀錄：卡片捲進畫面時逐一浮現（ScrollTrigger.batch）
 *      - 留言板捲動進度條、背景大字視差（scrub：跟著捲動同步）
 *      - 手機版：每頁在頁內捲動時，內容進場 + 視差
 *
 * GSAP 沒載入時（例如 CDN 連不上），這個檔案什麼都不做，ps-ui.js 會自動改用原本的動畫。
 */
window.TC = window.TC || {};

(function () {
  const gsap = window.gsap;
  if (!gsap) return;
  const ST = window.ScrollTrigger, OB = window.Observer;
  gsap.registerPlugin(...[ST, OB].filter(Boolean));
  document.documentElement.classList.add("gsap");

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = () => matchMedia("(max-width: 860px)").matches;
  const EASE = "power3.inOut";

  // 三種空間過場（和原本相同的鏡頭語言，改用 GSAP 的 3D 屬性）
  //   0↔1 鏡頭往下傾斜、1↔2 鏡頭橫移轉身、2↔3 往前穿過去
  const FX = [
    { out: { yPercent: -14, z: -520, rotationX: 26 }, in: { yPercent: 26, z: -360, rotationX: -22 } },
    { out: { xPercent: -24, z: -480, rotationY: 30 }, in: { xPercent: 30, z: -480, rotationY: -30 } },
    { out: { z: 260, scale: 1.18 }, in: { z: -700, scale: 0.82 } }
  ];
  const REST = { xPercent: 0, yPercent: 0, z: 0, rotationX: 0, rotationY: 0, scale: 1 };
  const CLEAR = "transform,opacity,filter,visibility";

  // 手機版：這個元素在頁面第一屏以下（要捲下去才看得到）→ 交給 ScrollTrigger
  function belowFold(n, sec) {
    const top = n.getBoundingClientRect().top - sec.getBoundingClientRect().top + sec.scrollTop;
    return top > sec.clientHeight * 0.9;
  }
  // 每一頁要依序浮現的元素（手機版只取第一屏，下面的捲到才浮現）
  function revealTargets(sec) {
    return [...sec.querySelectorAll(".reveal")]
      .filter(n => n.offsetParent !== null || n.closest(".hero-col"))
      .filter(n => !(mobile() && belowFold(n, sec)));
  }
  function revealTween(sec, delay) {
    const items = revealTargets(sec);
    if (!items.length) return null;
    return gsap.fromTo(items, { autoAlpha: 0, y: 26 }, {
      autoAlpha: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.09, delay: delay || 0, clearProps: "transform,opacity,visibility"
    });
  }
  // 首頁標題：Photo / Share 兩個字分別從不同方向滑入
  function heroTitle(sec, tl, at) {
    const w1 = sec.querySelector(".hero-title .w1"), w2 = sec.querySelector(".hero-title .w2");
    if (!w1 || !w2) return;
    tl.fromTo(w1, { xPercent: -12, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, duration: 1.1, ease: "expo.out", clearProps: "transform,opacity,visibility" }, at);
    tl.fromTo(w2, { xPercent: 14, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, duration: 1.1, ease: "expo.out", clearProps: "transform,opacity,visibility" }, at + 0.12);
  }

  TC.psAnim = {
    /* 換頁：目前這頁退到另一個空間，下一頁從另一個角度進來 */
    transition(from, to, dir, fxIndex, done) {
      const fx = FX[fxIndex] || FX[0];
      const outV = dir > 0 ? fx.out : fx.in, inV = dir > 0 ? fx.in : fx.out;
      gsap.killTweensOf([from, to]);
      gsap.set([from, to], { clearProps: CLEAR });
      const items = revealTargets(to);   // 先量位置，再開始變形
      const tl = gsap.timeline({
        defaults: { duration: 1.15, ease: EASE },
        onComplete() {
          gsap.set([from, to], { clearProps: CLEAR });
          done && done();
        }
      });
      tl.fromTo(from, { ...REST, autoAlpha: 1, filter: "blur(0px)" }, { ...outV, autoAlpha: 0, filter: "blur(8px)" }, 0);
      tl.fromTo(to, { ...inV, autoAlpha: 0, filter: "blur(8px)" }, { ...REST, autoAlpha: 1, filter: "blur(0px)" }, 0.12);
      // 內容在畫面轉到一半時開始依序浮現
      if (items.length) {
        tl.fromTo(items, { autoAlpha: 0, y: 30 }, {
          autoAlpha: 1, y: 0, duration: 0.85, ease: "power3.out", stagger: 0.08, clearProps: "transform,opacity,visibility"
        }, 0.5);
      }
      if (to.id === "home") heroTitle(to, tl, 0.45);
      return tl;
    },

    /* 直接跳到某頁（第一次載入、點選單）：只做內容進場 */
    reveal(sec) {
      if (!sec || reduce) return;
      if (sec.id === "home") {
        const tl = gsap.timeline();
        const items = revealTargets(sec).filter(n => !n.classList.contains("hero-title"));
        heroTitle(sec, tl, 0.1);
        if (items.length) tl.fromTo(items, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.09, clearProps: "transform,opacity,visibility" }, 0.25);
        return;
      }
      revealTween(sec, 0.05);
    },

    /* 滾輪 / 觸控切頁（GSAP Observer） */
    bindPager(step) {
      if (!OB) return false;
      OB.create({
        target: window,
        type: "wheel,touch",
        wheelSpeed: -1,          // 往下捲 = 下一頁；手指往上滑 = 下一頁
        tolerance: 50,
        preventDefault: false,   // 不擋原生捲動，讓頁內可以捲的區塊（留言板格子、手機版內容）照常捲
        ignore: ".modal, .drawer, .dock-list, .acct-pop",
        onUp: self => step(1, self.event),
        onDown: self => step(-1, self.event)
      });
      return true;
    },

    refresh() { if (ST) ST.refresh(); }
  };

  if (!ST || reduce) return;

  /* ---------- ScrollTrigger：捲動進場（batch），支援之後才加進來的卡片 ---------- */
  const seen = new WeakSet();
  function batchIn(nodes, scroller) {
    const fresh = nodes.filter(n => n.nodeType === 1 && !seen.has(n));
    if (!fresh.length) return;
    fresh.forEach(n => seen.add(n));
    gsap.set(fresh, { autoAlpha: 0, y: 40, rotation: () => gsap.utils.random(-1.2, 1.2) });
    ST.batch(fresh, {
      scroller,
      start: "top 96%",
      once: true,
      onEnter: els => gsap.to(els, { autoAlpha: 1, y: 0, rotation: 0, duration: 0.8, ease: "power3.out", stagger: 0.07, overwrite: true, clearProps: "transform,opacity,visibility" })
    });
  }
  // 卡片被移除（Vue 更新清單、切換模式）時，一併清掉它的 ScrollTrigger，避免殘留
  function sweep() { ST.getAll().forEach(t => { const el = t.trigger; if (el && el !== document.documentElement && !el.isConnected) t.kill(); }); }
  function watchList(container, selector, scrollerFn, extra) {
    if (!container) return;
    let queued = false;
    const run = () => {
      queued = false;
      sweep();
      const scroller = scrollerFn();
      const nodes = [...container.querySelectorAll(selector)];
      if (extra) extra(nodes.filter(n => !seen.has(n)), scroller);
      batchIn(nodes, scroller);
      ST.refresh();
    };
    new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } }).observe(container, { childList: true, subtree: true });
    run();
  }

  const grid = document.getElementById("grid");
  /* 照片視差：照片在框裡跟著捲動上下移動（scrub），越往下捲，照片相對外框往上移 —— 電腦版也看得到 */
  const parallax = new WeakSet();
  function photoParallax(cards, scroller) {
    cards.forEach(card => {
      const inner = card.querySelector(".ph-in");
      if (!inner || parallax.has(inner)) return;
      parallax.add(inner);
      gsap.fromTo(inner, { yPercent: -9 }, {
        yPercent: 9, ease: "none",
        scrollTrigger: { scroller, trigger: card, start: "top bottom", end: "bottom top", scrub: 0.4 }
      });
    });
  }
  // 留言板格狀模式（圖片系列 / 留言系列 / 我的 / 給我的）：卡片捲進來時逐一浮現 ＋ 照片視差
  watchList(grid, ".gi", () => grid, photoParallax);
  // 我的紀錄（右側抽屜）
  const drawer = document.getElementById("drawer");
  ["myPosts", "myLogs"].forEach(id => watchList(document.getElementById(id), "li", () => drawer));

  /* ---------- ScrollTrigger scrub：留言板捲動進度條 ---------- */
  const bar = document.querySelector("#board .board-bar");
  if (grid && bar) {
    const prog = document.createElement("i");
    prog.className = "scroll-prog";
    prog.setAttribute("aria-hidden", "true");
    bar.appendChild(prog);
    gsap.set(prog, { scaleX: 0 });
    ST.create({
      scroller: grid, trigger: grid, start: 0, end: "max",
      onUpdate: self => gsap.set(prog, { scaleX: self.progress })
    });
    // 標題跟著格子捲動微微上移、變淡（視差）
    const head = document.querySelector("#board .sec-head");
    if (head) {
      gsap.to(head, {
        y: -18, autoAlpha: 0.55, ease: "none",
        scrollTrigger: { scroller: grid, trigger: grid, start: 0, end: () => Math.min(600, grid.scrollHeight - grid.clientHeight) || 1, scrub: 0.6 }
      });
    }
  }

  /* ---------- 手機版：每頁在頁內捲動 → 第一屏以下的內容捲到才浮現 + 背景大字視差 ---------- */
  gsap.matchMedia().add("(max-width: 860px)", () => {
    document.querySelectorAll(".stage > section").forEach(sec => {
      sec.querySelectorAll(".reveal").forEach(n => {
        if (!belowFold(n, sec)) return;
        gsap.fromTo(n, { autoAlpha: 0, y: 36 }, {
          autoAlpha: 1, y: 0, duration: 0.7, ease: "power3.out",
          scrollTrigger: { scroller: sec, trigger: n, start: "top 92%", toggleActions: "play none none reverse" }
        });
      });
      const ghost = sec.querySelector(".ghost-word");
      if (ghost) {
        gsap.to(ghost, { yPercent: 60, ease: "none", scrollTrigger: { scroller: sec, start: 0, end: "+=900", scrub: true } });
      }
    });
  });

  addEventListener("resize", () => ST.refresh());
  if (mobile()) setTimeout(() => ST.refresh(), 600);
})();
