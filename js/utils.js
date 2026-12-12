/* =========================================================
   utils.js — 日期、分類顏色、小工具
   ========================================================= */
(function () {
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateKey(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
  function parseKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return { y, m, d };
  }
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }
  // 週一 = 0 … 週日 = 6
  function mondayIndex(y, m, d) { return (new Date(y, m - 1, d).getDay() + 6) % 7; }
  function weekday(y, m, d) { return WEEK[new Date(y, m - 1, d).getDay()]; }

  // 「今天」每次都重新取，網頁開過午夜也會正確
  function today() {
    const t = new Date();
    return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
  }
  function todayKey() { const t = today(); return dateKey(t.y, t.m, t.d); }
  function isPast(y, m, d) { return dateKey(y, m, d) < todayKey(); }
  function isToday(y, m, d) { return dateKey(y, m, d) === todayKey(); }

  // 兩個日期相差幾天（b - a）
  function dayDiff(aKey, bKey) {
    const a = parseKey(aKey), b = parseKey(bKey);
    return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  }
  function ddayLabel(key) {
    const n = dayDiff(todayKey(), key);
    if (n === 0) return 'D-DAY';
    return n > 0 ? 'D-' + n : 'D+' + (-n);
  }

  // 事項開頭的 emoji 決定分類顏色（同一個 emoji 永遠同一色）
  const PALETTE = ['#19F0FF', '#FF2BD6', '#3CFF9E', '#B07CFF', '#FF8A3C', '#5C8BFF', '#FF3B5C', '#FF9FE6'];   // 不放黃色：黃色只給「今天」
  const catMap = {};
  let nextIdx = 0;
  function colorForText(text) {
    const m = String(text).match(/^(\p{Extended_Pictographic}️?)/u);
    const key = m ? m[1] : '__default__';
    if (!(key in catMap)) {
      catMap[key] = key === '__default__' ? '#A99CD6' : PALETTE[nextIdx++ % PALETTE.length];
    }
    return catMap[key];
  }

  // 某一天所在那週的星期一（Date，時間歸零）
  function mondayOf(y, m, d) { return new Date(y, m - 1, d - mondayIndex(y, m, d)); }
  // 從星期一開始的 7 天
  function weekDays(monday) {
    const out = [];
    for (let i = 0; i < 7; i++) {
      const x = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      out.push({ y: x.getFullYear(), m: x.getMonth() + 1, d: x.getDate() });
    }
    return out;
  }

  function newId() { return Date.now() + '-' + Math.random().toString(36).slice(2, 7); }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = window.matchMedia('(max-width: 600px)');

  QC.util = {
    pad2, dateKey, parseKey, daysInMonth, mondayIndex, weekday,
    today, todayKey, isPast, isToday, dayDiff, ddayLabel,
    colorForText, newId, el, mondayOf, weekDays,
    reducedMotion: () => reducedMotion.matches,
    isMobile: () => mobile.matches,
    hasGsap: () => typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined'
  };
})();
