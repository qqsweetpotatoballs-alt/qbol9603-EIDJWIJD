/* =========================================================
   emoji.js — 右側隱藏式 emoji 複製欄（EMOJI.EXE）
   - 自動收集：事項開頭用過的 emoji，用得越多排越前面
   - 手動新增 / 移除：只影響這個欄位，不會動到月曆事項
   - 手動調整的結果存在雲端（store.emojiPrefs），各裝置同步
   ========================================================= */
(function () {
  const U = QC.util;
  const $ = (id) => document.getElementById(id);
  const IS_EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }) : null;
  const FALLBACK = /\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*)*|[\s\S]/gu;

  let deleting = false;

  // 切成「看起來是一個字」的單位，家庭、膚色、國旗等組合 emoji 不會被拆開
  function split(text) {
    return segmenter ? Array.from(segmenter.segment(text), s => s.segment) : (text.match(FALLBACK) || []);
  }
  // ☕ 和 ☕️ 視為同一個
  function keyOf(emoji) { return emoji.replace(/\uFE0F/g, ''); }

  function leading(text) {
    const out = [];
    for (const g of split(text.trimStart().slice(0, 60))) {
      if (!IS_EMOJI.test(g)) break;
      out.push(g);
    }
    return out;
  }

  // 欄位內容 = 事項裡用過的 + 手動新增的 − 移除的
  function list() {
    const prefs = QC.store.emojiPrefs;
    const hidden = new Set(prefs.hidden.map(keyOf));
    const map = new Map();
    QC.store.entries().forEach(e => leading(e.text).forEach((emoji, i) => {
      const k = keyOf(emoji);
      const row = map.get(k) || { emoji, count: 0, color: '' };
      row.count++;
      if (!i && !row.color) row.color = U.colorForText(e.text.trimStart());
      map.set(k, row);
    }));
    prefs.added.forEach(emoji => {
      if (!map.has(keyOf(emoji))) map.set(keyOf(emoji), { emoji, count: 0, color: '' });
    });
    return Array.from(map.entries())
      .filter(([k]) => !hidden.has(k))
      .map(([, row]) => row)
      .sort((a, b) => b.count - a.count);
  }

  function render() {
    const grid = $('emoGrid');
    const top = grid.scrollTop;
    grid.textContent = '';
    const rows = list();
    if (!rows.length) grid.appendChild(U.el('div', 'emo-empty', '還沒有 emoji，從下面加入'));
    rows.forEach(row => {
      const b = U.el('button', 'emo-item', row.emoji);
      b.type = 'button';
      b.dataset.emoji = row.emoji;
      if (row.color) b.style.setProperty('--cat', row.color);
      b.title = (deleting ? '移除 ' : '複製 ') + row.emoji + (row.count ? '（用過 ' + row.count + ' 次）' : '');
      b.setAttribute('aria-label', (deleting ? '移除 ' : '複製 ') + row.emoji);
      grid.appendChild(b);
    });
    grid.scrollTop = top;
  }

  // ---------- 複製 ----------
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* 改用舊方法 */ }
    const back = document.activeElement;
    const ta = U.el('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* 不支援 */ }
    ta.remove();
    if (back && back.focus) back.focus({ preventScroll: true });
    return ok;
  }

  async function copy(btn) {
    const emoji = btn.dataset.emoji;
    if (!await copyText(emoji)) { QC.ui.toast('瀏覽器不允許複製', { tag: 'ERR', err: true }); return; }
    btn.classList.add('is-hit');
    setTimeout(() => btn.classList.remove('is-hit'), 250);
    QC.ui.toast('已複製 ' + emoji, { tag: 'COPY', ms: 1400 });
    if (U.isMobile()) setOpen(false);          // 手機畫面小，複製完就讓出位置
  }

  // ---------- 新增 / 移除 ----------
  function add(text) {
    const found = split(text).filter(g => IS_EMOJI.test(g));
    if (!found.length) { QC.ui.toast('請輸入 emoji', { tag: 'ERR', err: true }); return false; }
    const shown = new Set(list().map(r => keyOf(r.emoji)));
    const fresh = found.filter((g, i) => !shown.has(keyOf(g)) && found.findIndex(x => keyOf(x) === keyOf(g)) === i);
    if (!fresh.length) { QC.ui.toast('這個 emoji 已經在欄位裡了', { tag: 'OK' }); return true; }
    const keys = new Set(fresh.map(keyOf));
    const p = QC.store.emojiPrefs;
    QC.store.setEmojiPrefs({
      added: p.added.filter(x => !keys.has(keyOf(x))).concat(fresh),
      hidden: p.hidden.filter(x => !keys.has(keyOf(x)))
    });
    const last = Array.from($('emoGrid').children).find(b => b.dataset.emoji && keyOf(b.dataset.emoji) === keyOf(fresh[fresh.length - 1]));
    if (last) last.scrollIntoView({ block: 'nearest' });
    QC.ui.toast('已加入 ' + fresh.join(' '), { tag: 'ADD' });
    return true;
  }

  function remove(emoji) {
    const k = keyOf(emoji);
    const p = QC.store.emojiPrefs;
    QC.store.setEmojiPrefs({
      added: p.added.filter(x => keyOf(x) !== k),
      hidden: p.hidden.filter(x => keyOf(x) !== k).concat(emoji)
    });
    QC.ui.toast('已從欄位移除 ' + emoji, { tag: 'DEL' });
  }

  // ---------- 開關 ----------
  function setDeleting(on) {
    deleting = on;
    $('emo').classList.toggle('is-deleting', on);
    $('emoDel').textContent = on ? '完成' : '刪除';
    $('emoDel').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('emoHint').textContent = on ? '點一下移除' : '點一下複製';
    render();
  }
  function setOpen(on) {
    $('emo').classList.toggle('is-open', on);
    $('emoTab').setAttribute('aria-expanded', on ? 'true' : 'false');
    $('emoTab').setAttribute('aria-label', on ? '收起 emoji 欄' : '打開 emoji 欄');
    if (!on && deleting) setDeleting(false);
  }

  function init() {
    const box = $('emo');
    // 點按鈕時不搶走焦點：正在月曆格子裡打字也能直接複製、貼上
    box.addEventListener('mousedown', ev => { if (ev.target.closest('button')) ev.preventDefault(); });
    $('emoTab').addEventListener('click', () => setOpen(!box.classList.contains('is-open')));
    $('emoClose').addEventListener('click', () => setOpen(false));
    $('emoDel').addEventListener('click', () => setDeleting(!deleting));
    $('emoGrid').addEventListener('click', ev => {
      const b = ev.target.closest('.emo-item');
      if (!b) return;
      if (!deleting) { copy(b); return; }
      const hadFocus = document.activeElement === b;
      const i = Array.from($('emoGrid').children).indexOf(b);
      remove(b.dataset.emoji);
      const rest = $('emoGrid').querySelectorAll('.emo-item');
      if (hadFocus) (rest[Math.min(i, rest.length - 1)] || $('emoDel')).focus();
    });
    $('emoForm').addEventListener('submit', ev => {
      ev.preventDefault();
      if (add($('emoInput').value)) $('emoInput').value = '';
    });
    // 在欄位裡按 Esc 只收起欄位；方向鍵不要切換月份
    box.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.stopPropagation(); setOpen(false); $('emoTab').focus(); }
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') ev.stopPropagation();
    });
    QC.store.onEmojiPrefs(render);
    render();
  }

  QC.emoji = { init, update: render };
})();
