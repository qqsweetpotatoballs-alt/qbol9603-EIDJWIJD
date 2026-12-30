/*
 * 第一頁：3D 透視走廊
 *  - 用 CSS 3D（perspective + preserve-3d）組出左牆、右牆、地板、天花板與盡頭的門
 *  - 往下滑：GSAP ScrollTrigger 推動「鏡頭」往前走（translateZ），中間的門越來越大，最後整個畫面就是門後的星空
 *  - 牆上的畫框 = 資料庫裡最新的投稿，資料一變就重新掛上
 */
window.TC = window.TC || {};

(function () {
  const C = TC.corridor = {};
  const $ = s => document.querySelector(s);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let vp, world, scene;
  let W, H, P, D, SEG, zEnd, door;
  let parts = [];        // 需要做可見度判斷的 3D 元素 {el, far, vis}
  let frames = [];       // 畫框槽位
  let shown = new Set(); // 已經掛過的投稿（用來判斷誰是「新的」）
  let lastPosts = [];
  const cam = { p: 0 };  // 0 → 1：走廊入口 → 穿過門

  /* ---------- 版面計算 ---------- */
  function measure() {
    W = scene.clientWidth;
    H = scene.clientHeight;
    P = Math.round(Math.max(W, H) * 0.55);  // 透視距離
    D = Math.round(P * 3.2);                 // 走廊深度
    SEG = Math.round(P * 0.38);              // 每一段牆的長度（必須小於 P）
    const portrait = W / H < 0.9;
    door = portrait ? { w: 0.62, h: 0.62 } : { w: 0.42, h: 0.74 };
    door.x = (1 - door.w) / 2;
    door.y = 0.97 - door.h;
    // 鏡頭要走到門放大到蓋滿整個畫面
    const sEnd = Math.max(2.7, 1.14 / door.w, 0.62 / (0.5 - door.y));
    zEnd = D + P - P / sEnd;
    vp.style.perspective = P + "px";
  }

  function add(cls, w, h, transform, far, extra) {
    const el = document.createElement("div");
    el.className = cls;
    el.style.width = w + "px";
    el.style.height = h + "px";
    el.style.transform = transform;
    if (extra) extra(el);
    world.appendChild(el);
    if (far != null) parts.push({ el, far, vis: true });
    return el;
  }

  /* ---------- 組出走廊 ---------- */
  function build() {
    world.innerHTML = "";
    parts = [];
    frames = [];
    const n = Math.ceil(D / SEG);
    for (let i = 0; i < n; i++) {
      const d0 = i * SEG;
      const len = Math.min(SEG, D - d0);
      const shade = (0.05 + 0.32 * (i / n)).toFixed(3); // 越深越暗
      const setShade = el => el.style.setProperty("--shade", shade);
      add("wall", len + 1, H, `translate3d(0,0,${-d0}px) rotateY(90deg)`, d0 + len, setShade);
      add("wall" + (i % 2 ? " win" : ""), len + 1, H, `translate3d(${W}px,0,${-(d0 + len)}px) rotateY(-90deg)`, d0 + len, setShade);
      add("floor" + (i % 2 ? " sun" : ""), W, len + 1, `translate3d(0,${H}px,${-(d0 + len)}px) rotateX(90deg)`, d0 + len, setShade);
      add("ceil", W, len + 1, `translate3d(0,0,${-d0}px) rotateX(-90deg)`, d0 + len, setShade);
    }

    // 盡頭的牆與門
    const back = add("back", W, H, `translate3d(0,0,${-D}px)`, null);
    const d = document.createElement("div");
    d.className = "door";
    Object.assign(d.style, {
      left: door.x * 100 + "%", top: door.y * 100 + "%",
      width: door.w * 100 + "%", height: (1 - door.y) * 100 + "%"
    });
    d.innerHTML = '<div class="door-label" id="doorLabel"><small>PAGE_02</small><b>用戶投稿</b><span>&gt; 穿過這扇門，把回憶上傳進來</span></div>';
    back.appendChild(d);

    // 畫框槽位：左右牆交錯，越新的投稿掛得越靠近入口
    const fw = Math.round(P * 0.34);
    const fh = Math.round(Math.min(H * 0.3, fw * 0.88));
    const slots = [];
    const per = Math.ceil(TC.config.wallSlots / 2);
    for (let i = 0; i < per; i++) {
      slots.push({ side: "l", d: D * (0.07 + i * 0.14) });
      slots.push({ side: "r", d: D * (0.13 + i * 0.14) });
    }
    slots.sort((a, b) => a.d - b.d).slice(0, TC.config.wallSlots).forEach((s, i) => {
      const y = Math.round(H * 0.43 - fh / 2 + (i % 3 - 1) * H * 0.035);
      const t = s.side === "l"
        ? `translate3d(4px,${y}px,${-s.d}px) rotateY(90deg)`
        : `translate3d(${W - 4}px,${y}px,${-(s.d + fw)}px) rotateY(-90deg)`;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "wf empty";
      el.style.width = fw + "px";
      el.style.height = fh + "px";
      el.style.transform = t;
      el.style.setProperty("--note-size", Math.max(11, Math.round(fh / 11)) + "px");
      el.innerHTML = '<span class="wf-swing"><span class="wf-card">[ EMPTY SLOT ]<br>等你掛上回憶</span></span>';
      world.appendChild(el);
      const f = { el, key: "", post: null };
      el.addEventListener("click", () => { if (f.post) TC.ui.openPost(f.post); });
      frames.push(f);
      parts.push({ el, far: s.d + fw, vis: true });
    });
  }

  /* ---------- 鏡頭 ---------- */
  function apply() {
    const z = zEnd * cam.p;
    const bob = reduce ? 0 : Math.sin(cam.p * 46) * Math.min(4, H * 0.005);
    world.style.transform = `translate3d(0,${bob.toFixed(2)}px,${z.toFixed(1)}px)`;
    // 已經走過、整段都在鏡頭後面的元素就隱藏（避免 3D 元素穿過鏡頭時破圖）
    for (const p of parts) {
      const vis = z - p.far < 0;
      if (vis !== p.vis) { p.vis = vis; p.el.style.visibility = vis ? "" : "hidden"; }
    }
    $("#progressBar").style.transform = `scaleX(${cam.p})`;
  }

  /* ---------- 把投稿掛到牆上 ---------- */
  function fillContent(f, post, idx) {
    const card = f.el.querySelector(".wf-card");
    card.className = "wf-card";
    card.textContent = "";
    if (!post) {
      f.el.classList.add("empty");
      f.el.setAttribute("aria-label", "空畫框");
      card.innerHTML = "[ EMPTY SLOT ]<br>等你掛上回憶";
      return;
    }
    f.el.classList.remove("empty");
    f.el.setAttribute("aria-label", `${TC.anon.post(post)}的${post.type === "image" ? "圖片" : "留言"}：${post.text || ""}`);
    if (post.type === "image") {
      const img = document.createElement("img");
      img.src = post.image; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
      TC.img.markPixel(img);
      card.appendChild(img);
    } else {
      card.classList.add("n" + (idx % 3));
      const note = document.createElement("span");
      note.className = "note";
      note.textContent = post.text;
      card.appendChild(note);
    }
    const who = document.createElement("span");
    who.className = "who";
    who.textContent = TC.anon.post(post);
    card.appendChild(who);
  }

  C.render = function (posts) {
    lastPosts = posts || [];
    const list = lastPosts.slice(0, frames.length);
    const firstRun = shown.size === 0;
    frames.forEach((f, i) => {
      const post = list[i] || null;
      const key = post ? post.id + ":" + post.updatedAt : "empty";
      f.post = post;
      if (f.key === key) return;
      f.key = key;
      fillContent(f, post, i);
      if (post && !firstRun && !shown.has(key)) {
        f.el.classList.remove("pop"); void f.el.offsetWidth; f.el.classList.add("pop");
      }
    });
    shown = new Set(list.map(p => p.id + ":" + p.updatedAt));
    if (!shown.size) shown.add("·");
  };

  /* ---------- 滑動時畫框會晃動（依滑動速度） ---------- */
  let swingTimer = 0;
  function swing(velocity) {
    if (reduce || !window.gsap) return;
    const now = performance.now();
    if (now - swingTimer < 80) return;
    swingTimer = now;
    const deg = Math.max(-9, Math.min(9, velocity / 260));
    gsap.to("#world .wf-swing", {
      rotation: deg, duration: 0.25, ease: "power2.out", overwrite: true,
      onComplete: () => gsap.to("#world .wf-swing", { rotation: 0, duration: 1.4, ease: "elastic.out(1, 0.3)" })
    });
  }

  /* ---------- 滑動動畫 ---------- */
  function setupScroll() {
    const hero = $("#hero"), hint = $("#scrollHint"), light = $("#doorLight");
    if (window.gsap && window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: "#corridor",
          start: "top top",
          end: "bottom bottom",
          scrub: 0.7,
          invalidateOnRefresh: true,
          onUpdate: self => swing(self.getVelocity())
        }
      });
      tl.to(cam, { p: 1, duration: 1, ease: "power1.inOut", onUpdate: apply }, 0)
        .to(hint, { autoAlpha: 0, duration: 0.04 }, 0)
        .to(hero, { autoAlpha: 0, yPercent: -40, scale: 0.86, duration: 0.16 }, 0.02)
        .to(light, { opacity: 1, duration: 0.45 }, 0.4)
        .to("#doorLabel", { autoAlpha: 1, duration: 0.12 }, 0.45)
        .to("#doorLabel", { autoAlpha: 0, duration: 0.08 }, 0.86)
        .to(vp, { opacity: 0, duration: 0.07 }, 0.93)
        .to(light, { opacity: 0, duration: 0.07 }, 0.93);
      C.timeline = tl;
    } else {
      // 備援：CDN 載不到 GSAP 時，用原生 scroll 事件做同樣的效果
      const track = $("#corridor");
      const label = () => $("#doorLabel");
      const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
      const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const onScroll = () => {
        const r = track.getBoundingClientRect();
        const t = clamp(-r.top / (r.height - innerHeight));
        cam.p = ease(t); apply();
        hint.style.opacity = t > 0.02 ? 0 : 1;
        hero.style.opacity = 1 - clamp((t - 0.02) / 0.16);
        light.style.opacity = 0.35 + 0.65 * clamp((t - 0.4) / 0.45) - clamp((t - 0.93) / 0.07);
        label().style.visibility = "visible";
        label().style.opacity = clamp((t - 0.45) / 0.12) - clamp((t - 0.86) / 0.08);
        vp.style.opacity = 1 - clamp((t - 0.93) / 0.07);
      };
      addEventListener("scroll", onScroll, { passive: true });
      C.refresh = onScroll;
      onScroll();
    }
  }

  C.init = function () {
    vp = $("#viewport3d");
    world = $("#world");
    scene = $("#scene");
    measure();
    build();
    apply();
    setupScroll();

    let lastW = W, lastH = H, t = 0;
    addEventListener("resize", () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const w = scene.clientWidth, h = scene.clientHeight;
        // 手機網址列伸縮只改一點點高度，不需要重建
        if (w === lastW && Math.abs(h - lastH) < 90) return;
        lastW = w; lastH = h;
        measure(); build();
        shown = new Set();
        C.render(lastPosts);
        apply();
        if (C.timeline) {
          // 門被重建了，時間軸也要重建（先把被動畫改過的樣式清掉）
          C.timeline.scrollTrigger.kill();
          C.timeline.kill();
          gsap.set(["#hero", "#scrollHint", "#doorLight"], { clearProps: "opacity,visibility,transform" });
          gsap.set(vp, { clearProps: "opacity" });
          setupScroll();
          ScrollTrigger.refresh();
        } else if (C.refresh) C.refresh();
      }, 160);
    });
  };
})();
