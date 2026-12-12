/* =========================================================
   corridor.js — PAGE_01 時間隧道
   - 用 CSS 3D 蓋出一點透視的霓虹走廊（牆、地板、天花板分 6 段）
   - 牆上的畫框 = 接下來的事項，越近的日期越靠近入口
   - GSAP ScrollTrigger（scrub）把捲動進度換成前進距離，門越來越大，最後蓋滿畫面進入月曆
   ========================================================= */
(function () {
  const U = QC.util;
  const cfg = QC.config;
  const $ = (id) => document.getElementById(id);

  const SEGMENTS = 6;
  const g = {};                       // 幾何數值（依視窗大小計算）
  const prog = { p: 0 };              // 前進進度 0–1（由 ScrollTrigger 推動）
  let segEls = [];                    // [{ els:[...], i }]
  let frameEls = [];                  // [{ node, inner, z }]
  let holoEl = null;
  let doorGlow = null;
  let world, viewport;

  // ---------- 幾何 ----------
  function measure() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const portrait = vh > vw;
    g.vw = vw; g.vh = vh;
    g.W = Math.round(vw * (portrait ? 1.04 : 0.9));
    g.H = Math.round(vh * (portrait ? 0.8 : 0.86));
    g.L = 3600;
    g.seg = g.L / SEGMENTS;
    g.P = Math.round(Math.max(480, Math.min(900, vw * 0.55)));
    g.doorW = Math.round(g.W * (portrait ? 0.62 : 0.36));   // 直式螢幕門寬 62%
    g.doorH = Math.round(g.H * 0.74);
    g.doorDy = (g.H - g.doorH) / 2;                         // 門的中心比走廊中心低多少
    // 門要蓋滿畫面需要的放大倍率 → 推算走到底的距離
    const s = Math.max(vw / g.doorW, vh / g.doorH) * 1.18;
    g.Tend = g.P + g.L - g.P / s;
    g.fw = Math.round(Math.min(380, g.H * 0.55));
    g.fh = Math.round(g.fw * 0.64);
    g.fy = -Math.round(g.H * 0.06);
  }

  function t3d(x, y, z, rot) { return 'translate3d(' + x + 'px,' + y + 'px,' + z + 'px) ' + (rot || ''); }

  // ---------- 建立走廊 ----------
  function build() {
    world.textContent = '';
    segEls = [];
    frameEls = [];
    const { W, H, seg, L } = g;
    viewport.style.perspective = g.P + 'px';

    for (let i = 0; i < SEGMENTS; i++) {
      const near = -i * seg, far = -(i + 1) * seg;
      const left = plane('plane plane--wall is-left', seg, H, t3d(-W / 2, -H / 2, near, 'rotateY(90deg)'));
      const right = plane('plane plane--wall is-right', seg, H, t3d(W / 2, -H / 2, far, 'rotateY(-90deg)'));
      const floor = plane('plane plane--floor', W, seg, t3d(-W / 2, H / 2, far, 'rotateX(90deg)'));
      const ceil = plane('plane plane--ceil', W, seg, t3d(-W / 2, -H / 2, near, 'rotateX(-90deg)'));
      segEls.push({ i, far, els: [left, right, floor, ceil] });
    }

    // 盡頭的牆 + 傳送門（門洞透明，看得到後面的星空）
    const side = (W - g.doorW) / 2;
    const end = U.el('div', 'end-wall');
    end.style.width = W + 'px';
    end.style.height = H + 'px';
    end.style.borderWidth = (H - g.doorH) + 'px ' + side + 'px 0 ' + side + 'px';
    end.style.transform = t3d(-W / 2, -H / 2, -L);
    const door = U.el('div', 'door');
    doorGlow = U.el('div', 'door-glow');
    const lights = U.el('div', 'door-lights');
    for (let k = 0; k < 7; k++) lights.appendChild(U.el('i'));
    door.append(doorGlow, lights, U.el('div', 'door-sign', 'PAGE_02 ▸ CALENDAR'));
    end.appendChild(door);
    world.appendChild(end);

    // 右牆全息螢幕：今天
    const hw = Math.round(g.fw * 1.15), hh = Math.round(g.fh * 1.1);
    holoEl = U.el('div', 'holo');
    holoEl.style.width = hw + 'px';
    holoEl.style.height = hh + 'px';
    holoEl.style.transform = t3d(W / 2 - 2, g.fy - hh / 2, -300 - hw / 2, 'rotateY(-90deg)');
    world.appendChild(holoEl);

    // 畫框：左右牆交錯
    const n = cfg.corridorFrames;
    const zStart = 520, zEnd = L - 560;
    for (let k = 0; k < n; k++) {
      const z = -(zStart + (zEnd - zStart) * (k / Math.max(1, n - 1)));
      const isLeft = k % 2 === 0;
      const node = U.el('div', 'frame');
      node.style.width = g.fw + 'px';
      node.style.height = g.fh + 'px';
      node.style.transform = isLeft
        ? t3d(-W / 2 + 2, g.fy - g.fh / 2, z + g.fw / 2, 'rotateY(90deg)')
        : t3d(W / 2 - 2, g.fy - g.fh / 2, z - g.fw / 2, 'rotateY(-90deg)');
      const inner = U.el('div', 'frame-in');
      node.appendChild(inner);
      world.appendChild(node);
      frameEls.push({ node, inner, z, isLeft });
    }
    fillFrames(new Set());
    fillHolo();
    apply();
  }

  function plane(cls, w, h, transform) {
    const n = U.el('div', cls);
    n.style.width = w + 'px';
    n.style.height = h + 'px';
    n.style.transform = transform;
    world.appendChild(n);
    return n;
  }

  // ---------- 內容 ----------
  function upcoming() {
    const tk = U.todayKey();
    return QC.store.entries().filter(e => e.key >= tk);
  }

  function fillFrames(newIds) {
    const list = upcoming().slice(0, frameEls.length);
    const tk = U.todayKey();
    frameEls.forEach((f, idx) => {
      const e = list[idx];
      f.inner.textContent = '';
      f.node.className = 'frame';
      if (!e) {
        f.node.classList.add('is-empty');
        f.inner.appendChild(U.el('span', 'frame-empty', '[ EMPTY SLOT ]'));
        return;
      }
      const { y, m, d } = U.parseKey(e.key);
      if (e.key === tk) f.node.classList.add('is-today');
      if (newIds.has(e.id)) f.node.classList.add('is-new');
      const top = U.el('div', 'frame-top');
      top.append(U.el('span', 'frame-date', U.pad2(m) + '.' + U.pad2(d)), U.el('span', 'frame-dday', U.ddayLabel(e.key)));
      const bar = U.el('div', 'frame-bar');
      bar.style.background = U.colorForText(e.text);
      bar.style.boxShadow = '0 0 10px ' + U.colorForText(e.text);
      f.inner.append(top, U.el('div', 'frame-week', y + ' · 星期' + U.weekday(y, m, d)), U.el('div', 'frame-text', e.text), bar);
    });
  }

  function fillHolo() {
    if (!holoEl) return;
    const t = U.today();
    const prefix = t.y + '-' + U.pad2(t.m) + '-';
    const monthCount = QC.store.entries().filter(e => e.key.startsWith(prefix)).length;
    const todayCount = QC.store.day(U.todayKey()).length;
    holoEl.textContent = '';
    const l1 = U.el('div', 'holo-line');
    l1.append(document.createTextNode('今天 '), U.el('span', 'vt', String(todayCount)), document.createTextNode(' 件・本月 '), U.el('span', 'vt', String(monthCount)), document.createTextNode(' 件'));
    holoEl.append(
      U.el('div', 'holo-city'),
      U.el('div', 'holo-kicker', 'TODAY // 星期' + U.weekday(t.y, t.m, t.d)),
      U.el('div', 'holo-date', U.pad2(t.m) + '.' + U.pad2(t.d)),
      l1
    );
  }

  function fillHero() {
    const t = U.today();
    $('heroToday').textContent = t.y + '.' + U.pad2(t.m) + '.' + U.pad2(t.d);
    const next = upcoming()[0];
    if (next) {
      const { m, d } = U.parseKey(next.key);
      $('heroNext').textContent = U.pad2(m) + '/' + U.pad2(d) + '（' + U.ddayLabel(next.key) + '）' + next.text;
    } else {
      $('heroNext').textContent = '目前沒有安排';
    }
  }

  // ---------- 套用前進距離 ----------
  function easeInOut(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }   // ≈ power1.inOut

  function apply() {
    const e = easeInOut(prog.p);
    const z = g.Tend * e;
    const y = -g.doorDy * e;
    world.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,' + z.toFixed(1) + 'px)';
    // 整段在鏡頭後方的牆就藏起來，避免 3D 元素穿過鏡頭破圖
    const cut = g.P - 2;
    segEls.forEach(s => {
      const hide = s.far + z > cut;
      s.els.forEach(n => { n.style.visibility = hide ? 'hidden' : ''; });
    });
    frameEls.forEach(f => { f.node.style.visibility = f.z + z > cut * 0.85 ? 'hidden' : ''; });
    if (holoEl) holoEl.style.visibility = -300 + z > cut * 0.85 ? 'hidden' : '';
  }

  // ---------- 畫框依捲動速度晃動，停下以彈性回正 ----------
  let swayTimer = null;
  function sway(velocity) {
    if (U.reducedMotion() || !U.hasGsap()) return;
    const r = Math.max(-9, Math.min(9, velocity / 260));
    if (Math.abs(r) < 0.4) return;
    frameEls.forEach(f => gsap.to(f.inner, { rotation: f.isLeft ? r : -r, duration: 0.25, overwrite: true }));
    clearTimeout(swayTimer);
    swayTimer = setTimeout(() => {
      frameEls.forEach(f => gsap.to(f.inner, { rotation: 0, duration: 1.4, ease: 'elastic.out(1, 0.3)', overwrite: true }));
    }, 140);
  }

  // ---------- 捲動時間軸 ----------
  let tl = null;
  function timeline() {
    const bar = $('corridorProgress');
    if (!U.hasGsap()) {
      // 沒有 GSAP 時的簡易版本
      const onScroll = () => {
        const sec = $('p1');
        const max = sec.offsetHeight - window.innerHeight;
        prog.p = Math.max(0, Math.min(1, -sec.getBoundingClientRect().top / max));
        apply();
        bar.style.transform = 'scaleX(' + prog.p + ')';
        $('hero').style.opacity = String(Math.max(0, 1 - prog.p / 0.18));
        $('scrollHint').style.opacity = String(Math.max(0, 1 - prog.p / 0.06));
        viewport.style.opacity = String(prog.p < 0.86 ? 1 : Math.max(0, 1 - (prog.p - 0.86) / 0.14));
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      return;
    }

    if (tl) { tl.scrollTrigger && tl.scrollTrigger.kill(); tl.kill(); }
    tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: '#p1',
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.7,
        onUpdate: self => {
          bar.style.transform = 'scaleX(' + self.progress.toFixed(3) + ')';
          sway(self.getVelocity());
        }
      }
    });
    tl.to(prog, { p: 1, duration: 1, onUpdate: apply }, 0)
      .to('#hero', { y: -160, opacity: 0, duration: 0.18 }, 0)
      .to('#scrollHint', { opacity: 0, duration: 0.06 }, 0)
      .to(doorGlow, { opacity: 1, duration: 0.45 }, 0.4)
      .fromTo('#portalCaption', { opacity: 0, scale: 0.55 }, { opacity: 1, scale: 1, duration: 0.41 }, 0.45)
      .to('#viewport3d', { opacity: 0, duration: 0.14 }, 0.86)
      .to('#portalCaption', { opacity: 0, scale: 1.4, duration: 0.08 }, 0.92);
  }

  // ---------- 開場 ----------
  function intro() {
    QC.ui.boot($('heroBoot'), ['> SYSTEM BOOT ...', '> CALENDAR_LINK OK']);
    if (!U.hasGsap() || U.reducedMotion()) return;
    gsap.from('.hero-title', { opacity: 0, y: 30, duration: 0.6, ease: 'steps(6)', delay: 0.2 });
    gsap.from('.hero-box, .hero-skip', { opacity: 0, y: 24, duration: 0.5, ease: 'steps(5)', delay: 0.55, stagger: 0.12 });
    // 走廊從遠處「開機」逐格推近
    gsap.from(viewport, { opacity: 0, duration: 0.8, ease: 'steps(5)' });   // opacity 只能放在 viewport3d
  }

  function init() {
    world = $('world');
    viewport = $('viewport3d');
    measure();
    build();
    fillHero();
    timeline();
    intro();

    let rt = null, lastW = window.innerWidth, lastH = window.innerHeight;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        // 手機網址列伸縮只改一點高度時不重建
        if (Math.abs(window.innerWidth - lastW) < 2 && Math.abs(window.innerHeight - lastH) < 120) return;
        lastW = window.innerWidth; lastH = window.innerHeight;
        measure();
        build();
        if (U.hasGsap()) ScrollTrigger.refresh();
      }, 200);
    });
  }

  function update(info) {
    fillFrames(info.newIds || new Set());
    fillHolo();
    fillHero();
  }

  QC.corridor = { init, update };
})();
