/* =========================================================
   timeline.js — PAGE_03 時間軸
   - 依日期排序、依月份分組；篩選（即將到來 / 已過去 / 全部）、搜尋、分頁
   - 時間線隨捲動畫出（scrub），每筆事項捲入時逐格滑入（ScrollTrigger.batch）
   ========================================================= */
(function () {
  const U = QC.util;
  const cfg = QC.config;
  const $ = (id) => document.getElementById(id);

  let filter = 'upcoming';
  let query = '';
  let shown = cfg.timelinePageSize;
  let batch = null;

  function list() {
    const tk = U.todayKey();
    let all = QC.store.entries();
    if (filter === 'upcoming') all = all.filter(e => e.key >= tk);
    if (filter === 'past') all = all.filter(e => e.key < tk).reverse();   // 已過去：最近的在上面
    if (query) {
      const q = query.toLowerCase();
      all = all.filter(e => e.text.toLowerCase().includes(q) || e.key.includes(q));
    }
    return all;
  }

  function render(newIds) {
    newIds = newIds || new Set();
    const box = $('tlList');
    box.textContent = '';
    const all = list();
    const tk = U.todayKey();
    $('tlCount').textContent = all.length + ' 筆';

    if (!all.length) {
      const msg = query ? '> NO MATCH\n找不到符合「' + query + '」的事項'
        : filter === 'upcoming' ? '> QUEUE EMPTY\n接下來沒有安排，去月曆新增吧'
        : '> NO RECORD\n還沒有任何紀錄';
      const empty = U.el('div', 'tl-empty');
      msg.split('\n').forEach((line, i) => { if (i) empty.appendChild(document.createElement('br')); empty.appendChild(document.createTextNode(line)); });
      box.appendChild(empty);
      $('tlMore').hidden = true;
      refreshFx();
      return;
    }

    let lastMonth = '';
    all.slice(0, shown).forEach(e => {
      const { y, m, d } = U.parseKey(e.key);
      const mk = y + '.' + U.pad2(m);
      if (mk !== lastMonth) {
        lastMonth = mk;
        box.appendChild(U.el('div', 'tl-month', mk));
      }
      const b = U.el('button', 'tl-item');
      b.type = 'button';
      b.style.setProperty('--cat', U.colorForText(e.text));
      if (e.key < tk) b.classList.add('is-past');
      if (e.key === tk) b.classList.add('is-today');
      if (newIds.has(e.id)) b.classList.add('is-new');
      const date = U.el('span', 'tl-date');
      date.append(U.el('span', 'vt', U.pad2(m) + '.' + U.pad2(d)), U.el('small', null, '星期' + U.weekday(y, m, d)));
      b.append(date, U.el('span', 'tl-text', e.text), U.el('span', 'tl-dday', U.ddayLabel(e.key)));
      b.setAttribute('aria-label', y + '年' + m + '月' + d + '日 ' + e.text + '，跳到月曆');
      b.addEventListener('click', () => QC.calendar.jumpTo(e.key));
      box.appendChild(b);
    });

    const rest = all.length - shown;
    $('tlMore').hidden = rest <= 0;
    $('tlMore').textContent = '載入更多（還有 ' + rest + ' 筆）';
    refreshFx();
  }

  // ---------- 捲動效果 ----------
  function refreshFx() {
    if (!U.hasGsap() || U.reducedMotion()) return;
    if (batch) { batch.forEach(t => t.kill()); batch = null; }
    // 已經捲到時間軸了：資料更新時直接顯示，不再藏起來重播
    if ($('tl').getBoundingClientRect().top < window.innerHeight) {
      gsap.set('#tlList .tl-item, #tlList .tl-month', { clearProps: 'opacity,transform' });
      return;
    }
    const nodes = document.querySelectorAll('#tlList .tl-item, #tlList .tl-month');
    gsap.set(nodes, { opacity: 0, x: -40 });
    batch = ScrollTrigger.batch(nodes, {
      start: 'top 92%',
      once: true,
      onEnter: els => gsap.to(els, { opacity: 1, x: 0, duration: 0.35, ease: 'steps(5)', stagger: 0.05, overwrite: true })
    });
    ScrollTrigger.refresh();
  }

  function initLine() {
    if (!U.hasGsap() || U.reducedMotion()) { $('tlLineFill').style.transform = 'scaleY(1)'; return; }
    gsap.to('#tlLineFill', {
      scaleY: 1,
      ease: 'none',
      scrollTrigger: { trigger: '#tl', start: 'top 70%', end: 'bottom 70%', scrub: 0.5 }
    });
  }

  function init() {
    document.querySelectorAll('.tl-toolbar .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        filter = btn.dataset.filter;
        shown = cfg.timelinePageSize;
        document.querySelectorAll('.tl-toolbar .seg-btn').forEach(b => {
          b.classList.toggle('is-on', b === btn);
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        render();
      });
    });
    let qt = null;
    $('tlSearch').addEventListener('input', ev => {
      clearTimeout(qt);
      qt = setTimeout(() => { query = ev.target.value.trim(); shown = cfg.timelinePageSize; render(); }, 150);
    });
    $('tlMore').addEventListener('click', () => { shown += cfg.timelinePageSize; render(); });
    render();
    initLine();
  }

  function update(info) { render((info && info.newIds) || new Set()); }

  QC.timeline = { init, update };
})();
