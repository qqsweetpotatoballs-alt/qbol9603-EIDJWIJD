/* =========================================================
   calendar.js — PAGE_02 月曆
   - 格子、事項新增 / 編輯 / 刪除（電腦：直接在格子裡改；手機：點日期開 DAY.EXE）
   - 年月快速跳轉、← → 切換月份、回到本月
   - 換月份時 glitch + 逐格進場；捲入畫面時視窗從傾斜轉正（scrub）
   ========================================================= */
(function () {
  const U = QC.util;
  const S = () => QC.store;
  const $ = (id) => document.getElementById(id);

  const t0 = U.today();
  const MODE_KEY = 'qcCalendarViewMode';
  let view = { y: t0.y, m: t0.m };                 // 月檢視：哪一年哪一月
  let week = U.mondayOf(t0.y, t0.m, t0.d);         // 週檢視：那一週的星期一（Date）
  let mode = 'month';                              // month | week
  try { if (localStorage.getItem(MODE_KEY) === 'week') mode = 'week'; } catch (e) { /* 讀不到就用月 */ }
  let popYear = t0.y;
  let editing = false;          // 正在格子裡輸入時，先不重畫（避免即時更新把輸入框洗掉）
  let pending = null;           // 輸入期間累積的更新
  let modalKey = null;

  // ---------- 單一事項 ----------
  function itemNode(key, entry, opts) {
    const it = U.el(opts && opts.tag || 'div', 'item');
    it.style.setProperty('--cat', U.colorForText(entry.text));
    it.dataset.id = entry.id;
    if (opts && opts.isNew) it.classList.add('is-new');

    const txt = U.el('span', 'txt', entry.text);
    if (!S().canEdit) { it.appendChild(txt); return it; }   // 唯讀：只顯示文字
    txt.title = '點一下可編輯';
    const del = U.el('button', 'del', '×');
    del.type = 'button';
    del.title = '刪除';
    del.setAttribute('aria-label', '刪除「' + entry.text + '」');

    del.addEventListener('click', ev => {
      ev.stopPropagation();
      S().remove(key, entry.id);
      QC.ui.toast('已刪除：' + entry.text, { tag: 'DEL' });
    });
    txt.addEventListener('click', ev => {
      if (U.isMobile() && !(opts && opts.inModal)) return;   // 手機格子裡交給 DAY.EXE
      ev.stopPropagation();
      startEdit(it, key, entry, opts && opts.inModal);
    });
    it.append(txt, del);
    return it;
  }

  function startEdit(it, key, entry, inModal) {
    editing = true;
    it.textContent = '';
    const input = U.el('input', 'edit-input');
    input.value = entry.text;
    input.setAttribute('aria-label', '編輯事項');
    it.appendChild(input);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    let done = false;
    function finish(save) {
      if (done) return;
      done = true;
      editing = false;
      const val = input.value.trim();
      if (save && val !== entry.text) S().update(key, entry.id, val);   // 清空 = 刪除
      else flush();
      if (inModal) renderModal();
    }
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
  }

  function startAdd(addRow, key) {
    if (addRow.querySelector('input')) { addRow.querySelector('input').focus(); return; }
    editing = true;
    addRow.textContent = '';
    const input = U.el('input', 'add-input');
    input.placeholder = '輸入事項後按 Enter';
    input.setAttribute('aria-label', '新增事項');
    addRow.appendChild(input);
    input.focus();
    let done = false;
    function finish(save) {
      if (done) return;
      done = true;
      editing = false;
      const val = input.value.trim();
      if (save && val) {
        S().add(key, val);
        // 連續輸入：新增後自動再開一個輸入框
        requestAnimationFrame(() => {
          const row = document.querySelector('.cell[data-key="' + key + '"] .add-row');
          if (row && save === 'again') startAdd(row, key);
        });
      } else flush();
    }
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); finish('again'); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
  }

  // ---------- 月曆格子 ----------
  function makeCell(y, m, d, newIds) {
    const key = U.dateKey(y, m, d);
    const isPast = U.isPast(y, m, d);
    const isToday = U.isToday(y, m, d);
    const weekend = U.mondayIndex(y, m, d) >= 5;

    const cell = U.el('div', 'cell');
    cell.dataset.key = key;
    if (isPast) cell.classList.add('is-past');
    if (isToday) cell.classList.add('is-today');
    if (weekend) cell.classList.add('is-weekend');
    cell.tabIndex = 0;
    cell.setAttribute('role', 'button');

    const items = S().day(key);
    cell.setAttribute('aria-label', m + '月' + d + '日 星期' + U.weekday(y, m, d) + (isToday ? '，今天' : '') + '，' + items.length + ' 件事項');

    const head = U.el('div', 'day-num');
    // 週檢視：日期寫成「月/日」，再加上星期（手機版用得到）
    head.appendChild(U.el('span', 'day-n', mode === 'week' ? m + '/' + d : String(d)));
    if (mode === 'week') head.appendChild(U.el('span', 'day-wk', '週' + U.weekday(y, m, d)));
    if (isToday) head.appendChild(U.el('span', 'day-tag', 'TODAY'));
    if (items.length > 2) head.appendChild(U.el('span', 'day-count', '+' + (items.length - 2)));
    cell.appendChild(head);

    const wrap = U.el('div', 'items');
    items.forEach(entry => wrap.appendChild(itemNode(key, entry, { isNew: newIds.has(entry.id) })));
    cell.appendChild(wrap);

    const ro = !S().canEdit;
    const addRow = U.el('div', 'add-row');
    if (!ro) {
      const addBtn = U.el('button', 'add-btn', '＋ 新增事項');
      addBtn.type = 'button';
      addBtn.addEventListener('click', ev => { ev.stopPropagation(); startAdd(addRow, key); });
      addRow.appendChild(addBtn);
      cell.appendChild(addRow);
    }

    cell.addEventListener('click', ev => {
      if (U.isMobile()) { openModal(key); return; }
      if (ro) return;
      if (ev.target === cell || ev.target === wrap || ev.target.closest('.day-num')) startAdd(addRow, key);
    });
    cell.addEventListener('keydown', ev => {
      if (ev.target !== cell) return;
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        if (U.isMobile()) openModal(key); else if (!ro) startAdd(addRow, key);
      }
    });
    return { cell, count: items.length, isPast };
  }

  function weekTitle(days) {
    const a = days[0], b = days[6];
    if (U.isMobile()) return a.y + ' ' + a.m + '/' + a.d + '–' + b.m + '/' + b.d;   // 手機版縮短
    if (a.y === b.y && a.m === b.m) return a.y + ' 年 ' + a.m + ' 月 ' + a.d + '–' + b.d + ' 日';
    if (a.y === b.y) return a.y + ' 年 ' + a.m + '/' + a.d + ' – ' + b.m + '/' + b.d;
    return a.y + '/' + a.m + '/' + a.d + ' – ' + b.y + '/' + b.m + '/' + b.d;
  }

  function render(newIds) {
    newIds = newIds || new Set();
    const grid = $('grid');
    grid.textContent = '';
    grid.classList.toggle('is-week', mode === 'week');
    $('calWin').dataset.mode = mode;

    let count = 0, past = 0, left = 0;
    const add = (y, m, d) => {
      const r = makeCell(y, m, d, newIds);
      count += r.count;
      if (r.isPast) past++; else left++;
      grid.appendChild(r.cell);
    };

    if (mode === 'week') {
      const days = U.weekDays(week);
      $('monthTitle').textContent = weekTitle(days);
      days.forEach(x => add(x.y, x.m, x.d));
    } else {
      $('monthTitle').textContent = view.y + ' 年 ' + view.m + ' 月';
      const lead = U.mondayIndex(view.y, view.m, 1);
      for (let i = 0; i < lead; i++) grid.appendChild(U.el('div', 'cell is-empty'));
      const total = U.daysInMonth(view.y, view.m);
      for (let d = 1; d <= total; d++) add(view.y, view.m, d);
    }

    const unit = mode === 'week' ? '本週' : '本月';
    $('statMonthLabel').textContent = unit + '事項';
    $('statPastLabel').textContent = unit + '已過天數';
    $('statLeftLabel').textContent = unit + '剩餘天數';
    $('todayBtn').textContent = mode === 'week' ? '回到本週' : '回到本月';
    $('prevBtn').setAttribute('aria-label', mode === 'week' ? '上一週' : '上個月');
    $('nextBtn').setAttribute('aria-label', mode === 'week' ? '下一週' : '下個月');
    document.querySelectorAll('.mode-btn').forEach(b => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    QC.ui.countTo($('statMonth'), count);
    QC.ui.countTo($('statAll'), S().count());
    QC.ui.countTo($('statPast'), past);
    QC.ui.countTo($('statLeft'), left);
    if (!$('monthPop').hidden) renderPop();
  }

  // 輸入期間被擋下的更新，結束輸入後補畫
  function flush() {
    if (pending) { const n = pending; pending = null; render(n); }
    else render();
  }

  // ---------- 換月份 / 換週：glitch + 逐格進場 ----------
  function switchMonth(next, dir) {
    view = next;
    animateSwitch(dir);
  }
  function switchWeek(monday, dir) {
    week = monday;
    view = { y: monday.getFullYear(), m: monday.getMonth() + 1 };
    animateSwitch(dir);
  }
  function animateSwitch(dir) {
    if (!U.hasGsap() || U.reducedMotion()) { render(); return; }
    const grid = $('grid');
    gsap.timeline()
      .to(grid, { x: dir * 10, skewX: dir * -6, opacity: 0.2, duration: 0.12, ease: 'steps(2)' })
      .add(() => {
        render();
        gsap.set(grid, { x: 0, skewX: 0, opacity: 1 });
        gsap.from(grid.querySelectorAll('.cell'), {
          opacity: 0,
          y: 10,
          duration: 0.24,
          ease: 'steps(3)',
          stagger: { each: 0.008, from: dir > 0 ? 'start' : 'end' }
        });
        gsap.fromTo('#monthTitle', { x: -dir * 8, opacity: 0 }, { x: 0, opacity: 1, duration: 0.2, ease: 'steps(3)' });
      });
  }
  function shift(delta) {
    if (mode === 'week') {
      const d = new Date(week);
      d.setDate(d.getDate() + delta * 7);
      switchWeek(d, delta);
      return;
    }
    let m = view.m + delta, y = view.y;
    if (m > 12) { m = 1; y++; }
    if (m < 1) { m = 12; y--; }
    switchMonth({ y, m }, delta);
  }

  // ---------- 月 / 週 切換 ----------
  function setMode(next) {
    if (next === mode) return;
    const t = U.today();
    if (next === 'week') {
      // 從月切到週：本月就看今天那週，其他月份看該月第一週
      const inMonth = view.y === t.y && view.m === t.m;
      week = inMonth ? U.mondayOf(t.y, t.m, t.d) : U.mondayOf(view.y, view.m, 1);
    } else {
      // 從週切回月：看這週星期四所在的月份（跨月週也落在多數天數那一邊）
      const thu = new Date(week);
      thu.setDate(thu.getDate() + 3);
      view = { y: thu.getFullYear(), m: thu.getMonth() + 1 };
    }
    mode = next;
    try { localStorage.setItem(MODE_KEY, mode); } catch (e) { /* 存不了就算了 */ }
    if (!U.hasGsap() || U.reducedMotion()) { render(); return; }
    const grid = $('grid');
    gsap.timeline()
      .to(grid, { scaleY: 0.04, opacity: 0.4, transformOrigin: '50% 0', duration: 0.16, ease: 'steps(3)' })
      .add(() => {
        render();
        gsap.fromTo(grid, { scaleY: 0.04, opacity: 0.4 }, { scaleY: 1, opacity: 1, duration: 0.22, ease: 'steps(4)', clearProps: 'transform,opacity' });
      });
  }

  // ---------- 年月選單 ----------
  function renderPop() {
    $('popYearLabel').textContent = popYear + ' 年';
    const g = $('popGrid');
    g.textContent = '';
    for (let mm = 1; mm <= 12; mm++) {
      const b = U.el('button', 'pop-m', mm + '月');
      b.type = 'button';
      if (popYear === view.y && mm === view.m) b.classList.add('is-cur');
      if (S().monthHasItems(popYear, mm)) {
        b.appendChild(U.el('span', 'dot'));
        b.setAttribute('aria-label', mm + '月，有事項');
      }
      b.addEventListener('click', () => {
        const dir = (popYear * 12 + mm) >= (view.y * 12 + view.m) ? 1 : -1;
        closePop();
        if (mode === 'week') {
          const t = U.today();
          const cur = popYear === t.y && mm === t.m;
          switchWeek(cur ? U.mondayOf(t.y, t.m, t.d) : U.mondayOf(popYear, mm, 1), dir);
        } else {
          switchMonth({ y: popYear, m: mm }, dir);
        }
      });
      g.appendChild(b);
    }
  }
  function openPop() {
    popYear = view.y;
    renderPop();
    const pop = $('monthPop');
    pop.hidden = false;
    $('monthTitle').setAttribute('aria-expanded', 'true');
    if (U.hasGsap() && !U.reducedMotion()) gsap.from(pop, { scaleY: 0.1, transformOrigin: '50% 0', duration: 0.2, ease: 'steps(4)' });
  }
  function closePop() {
    $('monthPop').hidden = true;
    $('monthTitle').setAttribute('aria-expanded', 'false');
  }

  // ---------- DAY.EXE ----------
  function openModal(key) {
    modalKey = key;
    renderModal();
    const m = $('dayModal');
    m.hidden = false;
    if (U.hasGsap() && !U.reducedMotion()) gsap.from('#dayModal .modal-win', { y: 40, opacity: 0, duration: 0.3, ease: 'steps(5)' });
    if (S().canEdit) setTimeout(() => $('dayInput').focus(), 50);
  }
  function closeModal() {
    $('dayModal').hidden = true;
    const key = modalKey;
    modalKey = null;
    const cell = key && document.querySelector('.cell[data-key="' + key + '"]');
    if (cell) cell.focus({ preventScroll: true });
  }
  function renderModal() {
    if (!modalKey) return;
    const { y, m, d } = U.parseKey(modalKey);
    const title = $('dayTitle');
    title.textContent = y + '.' + U.pad2(m) + '.' + U.pad2(d);
    title.appendChild(U.el('small', null, '星期' + U.weekday(y, m, d) + '・' + U.ddayLabel(modalKey)));
    const list = $('dayList');
    list.textContent = '';
    const items = S().day(modalKey);
    if (!items.length) list.appendChild(U.el('li', 'empty', '[ EMPTY ] 這天還沒有事項'));
    items.forEach(entry => list.appendChild(itemNode(modalKey, entry, { tag: 'li', inModal: true })));
  }

  // ---------- 從時間軸跳過來 ----------
  function jumpTo(key) {
    const { y, m } = U.parseKey(key);
    if (mode === 'week') {
      const { d } = U.parseKey(key);
      const mon = U.mondayOf(y, m, d);
      if (mon.getTime() !== week.getTime()) { week = mon; view = { y, m }; render(); }
    } else if (!(y === view.y && m === view.m)) {
      view = { y, m };
      render();
    }
    document.getElementById('p2').scrollIntoView({ behavior: U.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    setTimeout(() => {
      const cell = document.querySelector('.cell[data-key="' + key + '"]');
      if (!cell) return;
      cell.scrollIntoView({ behavior: U.reducedMotion() ? 'auto' : 'smooth', block: 'center' });
      cell.classList.remove('is-flash');
      void cell.offsetWidth;
      cell.classList.add('is-flash');
    }, 650);
  }

  // ---------- 捲動效果 ----------
  function scrollFx() {
    if (!U.hasGsap() || U.reducedMotion()) return;
    // 月曆視窗從傾斜、縮小、偏暗慢慢轉正（scrub）
    gsap.fromTo('#calWin',
      { rotateX: 16, scale: 0.92, opacity: 0.35, transformPerspective: 1200 },
      { rotateX: 0, scale: 1, opacity: 1, ease: 'none',
        scrollTrigger: { trigger: '#calWin', start: 'top bottom', end: 'top 35%', scrub: 0.6 } });
    // 第一次捲到月曆時，格子逐格出現
    ScrollTrigger.create({
      trigger: '#grid',
      start: 'top 85%',
      once: true,
      onEnter: () => gsap.from('#grid .cell', { opacity: 0, scale: 0.6, duration: 0.3, ease: 'steps(4)', stagger: { each: 0.012, grid: 'auto', from: 'start' } })
    });
  }

  function init() {
    $('prevBtn').addEventListener('click', () => shift(-1));
    $('nextBtn').addEventListener('click', () => shift(1));
    $('todayBtn').addEventListener('click', () => {
      const t = U.today();
      if (mode === 'week') {
        const mon = U.mondayOf(t.y, t.m, t.d);
        switchWeek(mon, mon >= week ? 1 : -1);
        return;
      }
      const dir = (t.y * 12 + t.m) >= (view.y * 12 + view.m) ? 1 : -1;
      switchMonth({ y: t.y, m: t.m }, dir);
    });
    document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
    $('syncBtn').addEventListener('click', () => { S().resync(); QC.ui.toast('重新連線同步中…', { tag: 'SYNC' }); });

    $('monthTitle').addEventListener('click', ev => {
      ev.stopPropagation();
      if ($('monthPop').hidden) openPop(); else closePop();
    });
    $('popYearPrev').addEventListener('click', ev => { ev.stopPropagation(); popYear--; renderPop(); });
    $('popYearNext').addEventListener('click', ev => { ev.stopPropagation(); popYear++; renderPop(); });
    document.addEventListener('click', ev => {
      const pop = $('monthPop');
      if (!pop.hidden && !pop.contains(ev.target) && ev.target.id !== 'monthTitle') closePop();
    });

    // DAY.EXE
    $('dayClose').addEventListener('click', closeModal);
    $('dayModal').addEventListener('click', ev => { if (ev.target.id === 'dayModal') closeModal(); });
    $('dayForm').addEventListener('submit', ev => {
      ev.preventDefault();
      const val = $('dayInput').value.trim();
      if (!val || !modalKey || !S().canEdit) return;
      S().add(modalKey, val);
      $('dayInput').value = '';
      $('dayInput').focus();
    });

    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') {
        if (!$('dayModal').hidden) closeModal();
        else if (!$('monthPop').hidden) closePop();
        return;
      }
      const tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || !$('dayModal').hidden) return;
      if (ev.key === 'ArrowLeft') shift(-1);
      if (ev.key === 'ArrowRight') shift(1);
    });

    // 過了午夜自動換「今天」
    let lastToday = U.todayKey();
    setInterval(() => {
      if (U.todayKey() !== lastToday) { lastToday = U.todayKey(); if (!editing) render(); }
    }, 60000);

    // 手機 / 電腦版面切換時重畫（週標題長短不同）
    const mq = window.matchMedia('(max-width: 600px)');
    if (mq.addEventListener) mq.addEventListener('change', () => { if (!editing) render(); });

    render();
    scrollFx();
  }

  function update(info) {
    const newIds = (info && info.newIds) || new Set();
    if (editing) {
      pending = pending || new Set();
      newIds.forEach(id => pending.add(id));
    } else {
      render(newIds);
    }
    if (modalKey && !document.querySelector('#dayList .edit-input')) renderModal();
  }

  QC.calendar = { init, update, jumpTo };
})();
