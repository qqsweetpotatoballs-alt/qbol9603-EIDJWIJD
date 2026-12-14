/* =========================================================
   ui.js — 共用介面：提示、連線狀態、開機文字、數字跳動、頁籤、備份匯出入
   ========================================================= */
(function () {
  const U = QC.util;
  const $ = (id) => document.getElementById(id);

  // ---------- Toast ----------
  let toastTween = null;
  let toastTimer = null;
  function toast(msg, opts) {
    opts = opts || {};
    const t = $('toast');
    t.textContent = '';
    if (opts.tag) t.appendChild(U.el('b', null, opts.tag));
    t.appendChild(document.createTextNode(msg));
    t.classList.toggle('is-err', !!opts.err);
    clearTimeout(toastTimer);
    if (U.hasGsap() && !U.reducedMotion()) {
      if (toastTween) toastTween.kill();
      toastTween = gsap.fromTo(t, { yPercent: 140, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.3, ease: 'steps(4)' });
    } else {
      t.style.transform = 'translate(-50%, 0)';
      t.style.opacity = '1';
    }
    toastTimer = setTimeout(() => {
      if (U.hasGsap() && !U.reducedMotion()) {
        toastTween = gsap.to(t, { yPercent: 140, opacity: 0, duration: 0.25, ease: 'steps(3)' });
      } else {
        t.style.opacity = '0';
      }
    }, opts.ms || 2200);
  }
  // GSAP 會接手 transform，先把置中交給它
  function prepToast() {
    if (U.hasGsap()) gsap.set('#toast', { x: 0, y: 0, xPercent: -50, yPercent: 140, opacity: 0 });
  }

  // ---------- 連線狀態 ----------
  function setConn(state, text) {
    const c = $('conn');
    c.dataset.state = state;
    $('connText').textContent = text;
    const live = $('calLive');
    if (live) live.classList.toggle('is-on', state === 'live' || state === 'saving');
  }

  // ---------- 開機文字（逐字打出 + 游標） ----------
  function boot(target, lines, done) {
    target.textContent = '';
    const cursor = U.el('span', 'cursor');
    if (U.reducedMotion()) {
      target.textContent = lines.join('\n');
      target.appendChild(cursor);
      if (done) done();
      return;
    }
    let li = 0, ci = 0;
    const id = (target._bootId = (target._bootId || 0) + 1);   // 重打時取消上一輪
    const text = document.createTextNode('');
    target.appendChild(text);
    target.appendChild(cursor);
    (function tick() {
      if (target._bootId !== id) return;
      if (li >= lines.length) { if (done) done(); return; }
      const line = lines[li];
      ci++;
      text.data = lines.slice(0, li).join('\n') + (li ? '\n' : '') + line.slice(0, ci);
      if (ci >= line.length) { li++; ci = 0; setTimeout(tick, 220); }
      else setTimeout(tick, 28);
    })();
  }

  // ---------- 數字跳動（逐格） ----------
  function countTo(node, value) {
    const from = Number(node.dataset.v || 0);
    node.dataset.v = value;
    if (!U.hasGsap() || U.reducedMotion() || from === value) { node.textContent = value; return; }
    const o = { v: from };
    gsap.to(o, {
      v: value,
      duration: 0.6,
      ease: 'steps(8)',
      onUpdate: () => { node.textContent = Math.round(o.v); }
    });
  }

  // ---------- 頂部頁籤：依捲動位置自動亮起 ----------
  function setTab(id) {
    document.querySelectorAll('.tab').forEach(a => a.classList.toggle('is-on', a.dataset.tab === id));
  }
  function initTabs() {
    if (U.hasGsap()) {
      ['p1', 'p2', 'p3'].forEach(id => {
        ScrollTrigger.create({
          trigger: '#' + id,
          start: 'top 45%',
          end: 'bottom 45%',
          onToggle: self => { if (self.isActive) setTab(id); }
        });
      });
    } else if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => {
        entries.forEach(e => { if (e.isIntersecting) setTab(e.target.id); });
      }, { rootMargin: '-45% 0px -54% 0px' });
      ['p1', 'p2', 'p3'].forEach(id => io.observe(document.getElementById(id)));
    }
    // 點頁籤：平滑捲動（減少動態時直接跳）
    document.querySelectorAll('a[href^="#p"]').forEach(a => {
      a.addEventListener('click', ev => {
        const target = document.querySelector(a.getAttribute('href'));
        if (!target) return;
        ev.preventDefault();
        target.scrollIntoView({ behavior: U.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      });
    });
  }

  // ---------- 捲入畫面時逐格出現 ----------
  function initReveal() {
    const items = document.querySelectorAll('[data-reveal]');
    if (!U.hasGsap() || U.reducedMotion()) return;
    items.forEach(node => {
      gsap.from(node, {
        y: 40,
        opacity: 0,
        duration: 0.5,
        ease: 'steps(6)',
        scrollTrigger: { trigger: node, start: 'top 88%', once: true }
      });
    });
  }

  // ---------- 備份匯出 / 匯入 ----------
  function initBackup() {
    $('exportBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(QC.store.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const t = U.today();
      const a = document.createElement('a');
      a.href = url;
      a.download = 'calendar-backup-' + t.y + U.pad2(t.m) + U.pad2(t.d) + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('已下載備份檔', { tag: 'SAVE' });
    });
    $('importBtn').addEventListener('click', () => {
      if (!QC.store.canEdit) { toast('唯讀帳號不能匯入', { tag: 'ERR', err: true }); return; }
      $('importFile').click();
    });
    $('importFile').addEventListener('change', ev => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const incoming = JSON.parse(reader.result);
          if (typeof incoming !== 'object' || incoming === null || Array.isArray(incoming)) throw new Error('格式錯誤');
          QC.store.merge(incoming);
          toast('已匯入備份（與現有資料合併）', { tag: 'LOAD' });
        } catch (e) {
          toast('匯入失敗：檔案格式不正確', { tag: 'ERR', err: true });
        }
        ev.target.value = '';
      };
      reader.readAsText(file);
    });
  }

  QC.ui = { toast, prepToast, setConn, boot, countTo, initTabs, initReveal, initBackup };
})();
