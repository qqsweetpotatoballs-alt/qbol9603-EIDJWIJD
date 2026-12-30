/*
 * 第二頁：時光漩渦
 *  - 所有投稿沿著螺旋排在投稿表單周圍，越靠內轉得越快（漩渦感）
 *  - 滑進這一頁時（ScrollTrigger）：卡片從外面被「吸」進來；繼續滑會加速旋轉
 *  - 新投稿會從中心的漩渦口冒出來
 */
window.TC = window.TC || {};

(function () {
  const V = TC.vortex = {};
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 黃金角 ≈ 137.5°

  let box, stage;
  const cards = new Map(); // id → {el, post, born, key}
  let order = [];
  const st = { spin: 0, boost: 0, spread: 1, scrollSpin: 0 };
  const MIN_CARDS = 26;
  let Rmin = 200, Rmax = 500, running = true, firstRender = true;

  function measure() {
    const w = stage.clientWidth, h = stage.clientHeight;
    const m = Math.min(w, h);
    Rmin = Math.max(m * 0.34, Math.min(w * 0.5, 280));
    Rmax = Math.max(w, h) * 0.52;
    if (w < 600) { Rmin = Math.min(h * 0.34, 290); Rmax = Math.max(h * 0.52, Rmin + 120); }
  }

  function makeCard(post, i) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "vcard";
    const inner = document.createElement("span");
    inner.className = "in";
    el.appendChild(inner);
    el.addEventListener("click", () => TC.ui.openPost(cards.get(el.dataset.id).post));
    return el;
  }

  function fill(c, i, vid) {
    const p = c.post, inner = c.el.querySelector(".in");
    inner.textContent = "";
    c.el.dataset.id = vid;
    c.el.className = "vcard" + (p.type === "text" ? " n" + (i % 3) : "");
    if (TC.data.user && p.mine) c.el.classList.add("mine");
    c.el.setAttribute("aria-label", `${TC.anon.post(p)}：${p.text || "圖片"}`);
    if (p.type === "image") {
      const img = document.createElement("img");
      img.src = p.image; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
      TC.img.markPixel(img);
      inner.appendChild(img);
    } else {
      const n = document.createElement("span");
      n.className = "note";
      n.textContent = p.text;
      inner.appendChild(n);
    }
    const who = document.createElement("span");
    who.className = "who";
    who.textContent = TC.anon.post(p);
    inner.appendChild(who);
  }

  V.render = function (posts) {
    const src = (posts || []).slice(0, TC.config.vortexMax);
    // 投稿太少時重複排列，讓漩渦看起來是滿的（點下去仍是同一則投稿）
    const list = src.map(p => ({ vid: p.id, p }));
    for (let k = 1; src.length && list.length < MIN_CARDS; k++) src.forEach(p => { if (list.length < MIN_CARDS) list.push({ vid: p.id + "~" + k, p }); });
    const ids = new Set(list.map(x => x.vid));
    // 被刪除的卡片：淡出後移除
    for (const [id, c] of cards) {
      if (!ids.has(id)) {
        c.el.classList.add("out");
        setTimeout(() => c.el.remove(), 450);
        cards.delete(id);
      }
    }
    list.forEach(({ vid, p }, i) => {
      let c = cards.get(vid);
      const key = p.updatedAt + ":" + (TC.data.user ? TC.data.user.uid : "") + (p.mine ? ":m" : "");
      if (!c) {
        c = { el: makeCard(p, i), post: p, born: firstRender ? 0 : performance.now(), key: "" };
        cards.set(vid, c);
        box.appendChild(c.el);
      }
      c.post = p;
      if (c.key !== key) { c.key = key; fill(c, i, vid); }
    });
    order = list.map(x => x.vid);
    firstRender = false;
    place(performance.now());
  };

  const backOut = t => { const s = 1.6; t -= 1; return t * t * ((s + 1) * t + s) + 1; };

  function place(now) {
    const N = Math.max(order.length, 1);
    order.forEach((id, i) => {
      const c = cards.get(id);
      if (!c) return;
      const t = (i + 0.5) / N;
      let k = 1;
      if (c.born) { k = Math.min(1, (now - c.born) / 1100); if (k >= 1) c.born = 0; }
      const ek = backOut(k);
      const r = (Rmin + (Rmax - Rmin) * Math.sqrt(t)) * st.spread * (0.15 + 0.85 * Math.min(1, ek));
      const a = i * GOLDEN + (st.spin + st.scrollSpin) * (1.5 - t);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.8;
      // 卡片沿著切線傾斜，但壓在 ±40° 內，圖片和字都還看得清楚
      let rot = ((a * 180 / Math.PI + 90) % 360 + 540) % 360 - 180;
      if (rot > 90) rot -= 180; else if (rot < -90) rot += 180;
      rot *= 0.45;
      const s = (0.72 + 0.42 * t) * Math.max(0.05, ek);
      c.el.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${s.toFixed(3)})`;
      c.el.style.zIndex = String(10 + Math.round(t * 20));
    });
  }

  let prev = performance.now();
  function tick() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (running) {
      if (!reduce) st.spin += dt * (0.1 + st.boost);
      st.boost *= 0.94;
      place(now);
    }
  }

  function setupScroll() {
    if (window.gsap && window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      // 進場：卡片從很外面被吸進漩渦，表單彈出
      gsap.timeline({ scrollTrigger: { trigger: "#submit", start: "top bottom", end: "top top", scrub: 0.8 } })
        .fromTo(st, { spread: 1.9 }, { spread: 1, ease: "power2.out", duration: 1 }, 0)
        .fromTo("#postForm", { y: 90, scale: 0.86, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, ease: "back.out(1.5)", duration: 0.5 }, 0.5)
        .fromTo(".portal", { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0.2);
      // 停留在這頁時，滑動 = 轉動漩渦
      ScrollTrigger.create({
        trigger: "#submit", start: "top top", end: "bottom bottom", scrub: true,
        onUpdate: self => {
          st.scrollSpin = self.progress * Math.PI * 1.6;
          st.boost = Math.min(2.5, st.boost + Math.abs(self.getVelocity()) / 9000);
        }
      });
      ScrollTrigger.create({ trigger: "#submit", start: "top bottom", end: "bottom top", onToggle: s => { running = s.isActive; } });
      gsap.ticker.add(tick);
    } else {
      const track = document.getElementById("submit");
      const onScroll = () => {
        const r = track.getBoundingClientRect();
        const enter = Math.max(0, Math.min(1, 1 - r.top / innerHeight));
        st.spread = 1 + 0.9 * (1 - enter) * (1 - enter);
        st.scrollSpin = Math.max(0, Math.min(1, -r.top / (r.height - innerHeight))) * Math.PI * 1.6;
        running = r.top < innerHeight && r.bottom > 0;
      };
      addEventListener("scroll", onScroll, { passive: true });
      onScroll();
      const loop = () => { tick(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  }

  V.init = function () {
    box = document.getElementById("vortex");
    stage = document.getElementById("stage");
    measure();
    addEventListener("resize", () => { measure(); place(performance.now()); });
    setupScroll();
  };
})();
