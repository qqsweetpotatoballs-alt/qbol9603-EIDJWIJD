/* =========================================================
   background.js — 像素星空（含捲動視差）與 0/1 資料雨
   兩張 Canvas 都以半解析度繪製再放大，保留像素感也比較省電
   ========================================================= */
(function () {
  const U = QC.util;

  function initStars() {
    const cv = document.getElementById('bgStars');
    const ctx = cv.getContext('2d');
    const SCALE = 3;                 // 每個像素放大 3 倍
    let w = 0, h = 0, stars = [];
    const COLORS = ['#E8F7FF', '#19F0FF', '#FF2BD6', '#F7FF3C', '#A99CD6'];

    function resize() {
      w = Math.ceil(window.innerWidth / SCALE);
      h = Math.ceil(window.innerHeight / SCALE);
      cv.width = w;
      cv.height = h;
      const n = Math.round(w * h / 180);
      stars = [];
      for (let i = 0; i < n; i++) {
        stars.push({
          x: Math.random() * w,
          y: Math.random() * h * 3,         // 比畫面高，捲動時才有東西可以移入
          z: 0.15 + Math.random() * 0.85,   // 深度：越近移動越多
          c: COLORS[(Math.random() * COLORS.length) | 0],
          p: Math.random() * 6,             // 閃爍相位
          big: Math.random() < 0.08
        });
      }
    }

    let frame = 0;
    function draw() {
      ctx.clearRect(0, 0, w, h);
      const sy = window.scrollY / SCALE;
      for (const s of stars) {
        // 閃爍用逐格（steps）：每 8 格切換一次亮度
        const on = ((Math.floor(frame / 8 + s.p)) % 6) !== 0;
        if (!on) continue;
        let y = (s.y - sy * s.z * 0.35) % (h * 3);
        if (y < 0) y += h * 3;
        if (y > h) continue;
        ctx.fillStyle = s.c;
        ctx.globalAlpha = 0.35 + s.z * 0.65;
        const size = s.big ? 2 : 1;
        ctx.fillRect(s.x | 0, y | 0, size, size);
        if (s.big && s.z > 0.7) {         // 大星星畫十字光芒
          ctx.globalAlpha *= 0.5;
          ctx.fillRect((s.x | 0) - 1, (y | 0) + 0.5, 4, 1);
          ctx.fillRect((s.x | 0) + 0.5, (y | 0) - 1, 1, 4);
        }
      }
      ctx.globalAlpha = 1;
    }

    resize();
    window.addEventListener('resize', resize);

    if (U.reducedMotion()) {
      draw();
      window.addEventListener('scroll', draw, { passive: true });
      window.addEventListener('resize', draw);
      return;
    }
    let last = 0;
    (function loop(t) {
      requestAnimationFrame(loop);
      if (document.hidden) return;
      if (t - last < 33) return;          // 約 30fps
      last = t;
      frame++;
      draw();
    })(0);
  }

  function initRain() {
    if (U.reducedMotion()) return;
    const cv = document.getElementById('bgRain');
    const ctx = cv.getContext('2d');
    const SIZE = 16;
    let cols = 0, drops = [];

    function resize() {
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
      cols = Math.ceil(cv.width / SIZE);
      drops = Array.from({ length: cols }, () => Math.random() * -60);
      ctx.font = SIZE + 'px VT323, monospace';
    }
    resize();
    window.addEventListener('resize', resize);

    let last = 0;
    (function loop(t) {
      requestAnimationFrame(loop);
      if (document.hidden) return;
      if (t - last < 70) return;          // 低幀率，逐格感
      last = t;
      ctx.fillStyle = 'rgba(7, 4, 15, 0.22)';
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < cols; i++) {
        if (i % 2) continue;              // 隔一欄才下雨，比較疏
        const y = drops[i] * SIZE;
        ctx.fillStyle = Math.random() < 0.08 ? '#FF2BD6' : '#3CFF9E';
        ctx.fillText(Math.random() < 0.5 ? '0' : '1', i * SIZE, y);
        drops[i] += 1;
        if (y > cv.height && Math.random() > 0.975) drops[i] = Math.random() * -20;
      }
    })(0);
  }

  // 月曆和時間軸是閱讀區：進來時讓資料雨變淡
  function initReadingZone() {
    const set = on => document.body.classList.toggle('is-reading', on);
    if (U.hasGsap()) {
      ScrollTrigger.create({ trigger: '#p2', start: 'top 70%', endTrigger: '#p3', end: 'bottom top', onToggle: self => set(self.isActive) });
    } else if ('IntersectionObserver' in window) {
      const seen = new Set();
      const io = new IntersectionObserver(es => {
        es.forEach(e => { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); });
        set(seen.size > 0);
      }, { rootMargin: '-30% 0px -30% 0px' });
      ['p2', 'p3'].forEach(id => io.observe(document.getElementById(id)));
    }
  }

  QC.background = { init() { initStars(); initRain(); initReadingZone(); } };
})();
