/* =========================================================
   store.js — 資料層
   - 本機快取：一打開就先顯示上次的資料，沒網路也能用
   - Firestore onSnapshot：任何裝置（含 Cowork Dashboard）一改，這裡立刻收到
   - 寫回雲端時保持舊格式（payload 字串 + updatedAt 整數），其他程式照樣讀得懂
   ========================================================= */
(function () {
  const cfg = QC.config;
  const U = QC.util;

  let data = {};              // { "YYYY-MM-DD": [{ id, text }] }
  let mode = 'local';         // local | live | demo
  let db = null;
  let docRef = null;
  let unsub = null;
  let retryTimer = null;
  let pushTimer = null;
  let pushing = false;
  let dirty = false;          // 有本機修改還沒寫回雲端
  let firstSnap = true;
  let lastJson = '';

  let canEdit = true;          // 唯讀帳號登入後由 auth.js 設成 false

  const changeFns = [];
  const statusFns = [];

  function emit(info) { changeFns.forEach(fn => { try { fn(info); } catch (e) { console.error(e); } }); }
  function status(state, text) { statusFns.forEach(fn => fn(state, text)); }

  // ---------- 本機快取 ----------
  function loadCache() {
    try { return JSON.parse(localStorage.getItem(cfg.localCacheKey) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function saveCache() {
    if (mode === 'demo') return;
    try { localStorage.setItem(cfg.localCacheKey, JSON.stringify(data)); } catch (e) { /* 空間不足或被擋：略過 */ }
  }

  function clean(obj) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(k => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(obj[k])) return;
      const arr = obj[k]
        .filter(x => x && typeof x.text === 'string' && x.text.trim())
        .map(x => ({ id: String(x.id || U.newId()), text: x.text }));
      if (arr.length) out[k] = arr;
    });
    return out;
  }

  function idSet(obj) {
    const s = new Set();
    Object.keys(obj).forEach(k => obj[k].forEach(x => s.add(x.id)));
    return s;
  }
  function diffNew(oldObj, newObj) {
    const before = idSet(oldObj);
    const added = new Set();
    Object.keys(newObj).forEach(k => newObj[k].forEach(x => { if (!before.has(x.id)) added.add(x.id); }));
    return added;
  }

  // ---------- 即時同步（Firestore） ----------
  function canUseFirebase() {
    return typeof window.firebase !== 'undefined' && firebase.apps && firebase.firestore;
  }

  function subscribe() {
    if (!db) return;
    clearTimeout(retryTimer);
    if (unsub) unsub();
    status('connecting', '連線中…');
    unsub = docRef.onSnapshot({ includeMetadataChanges: true }, snap => {
      if (snap.metadata.hasPendingWrites) return;          // 自己剛寫的，等伺服器確認
      if (snap.metadata.fromCache) { status('connecting', '連線中…'); return; }

      mode = 'live';
      if (!snap.exists) {
        status('live', '即時連線中');
        firstSnap = false;
        return;
      }
      let incoming = {};
      try { incoming = clean(JSON.parse(snap.get('payload') || '{}')); } catch (e) { incoming = {}; }
      const json = JSON.stringify(incoming);

      if (dirty) {                                         // 本機改到一半：以本機為準，稍後寫回
        status('live', '即時連線中');
        return;
      }
      if (json !== lastJson) {
        const newIds = firstSnap ? new Set() : diffNew(data, incoming);
        data = incoming;
        lastJson = json;
        saveCache();
        emit({ source: firstSnap ? 'sync' : 'remote', newIds });
      }
      firstSnap = false;
      status('live', '即時連線中');
    }, err => {
      console.warn('[store] onSnapshot', err);
      status('err', err && err.code === 'permission-denied' ? '沒有讀取權限' : '連線中斷，重試中');
      retryTimer = setTimeout(subscribe, 15000);
    });
  }

  function schedulePush() {
    if (!canEdit) return;
    lastJson = JSON.stringify(data);
    saveCache();
    if (mode === 'demo' || !docRef) return;
    dirty = true;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, cfg.pushDelay);
  }

  async function push() {
    if (pushing) { pushTimer = setTimeout(push, 300); return; }
    pushing = true;
    const snapshotJson = JSON.stringify(data);
    status('saving', '儲存中…');
    try {
      await docRef.set({ payload: snapshotJson, updatedAt: Date.now() }, { merge: true });
      if (JSON.stringify(data) === snapshotJson) dirty = false;
      status('live', '即時連線中');
    } catch (e) {
      console.warn('[store] push', e);
      status('err', '儲存失敗，已保留在本機');
    } finally {
      pushing = false;
    }
  }

  // ---------- 對外 API ----------
  const store = {
    get mode() { return mode; },
    get data() { return data; },
    get canEdit() { return canEdit; },
    setCanEdit(v) {
      canEdit = !!v;
      if (!canEdit) { clearTimeout(pushTimer); dirty = false; }
    },

    onChange(fn) { changeFns.push(fn); },
    onStatus(fn) { statusFns.push(fn); },

    init() {
      if (location.hash === '#demo') {
        mode = 'demo';
        data = QC.store.demoData();
        status('local', '示範模式');
      } else {
        data = clean(loadCache());
        status(canUseFirebase() ? 'connecting' : 'local', canUseFirebase() ? '連線中…' : '本機模式');
      }
      lastJson = JSON.stringify(data);
      emit({ source: 'cache', newIds: new Set() });
    },

    // 登入成功後由 auth.js 呼叫
    connect() {
      if (mode === 'demo' || !canUseFirebase()) return;
      if (!db) {
        db = firebase.firestore();
        docRef = db.doc(cfg.docPath);
      }
      firstSnap = true;
      subscribe();
    },
    disconnect() {
      if (unsub) { unsub(); unsub = null; }
      clearTimeout(retryTimer);
    },
    resync() {
      if (mode === 'demo') { status('local', '示範模式'); return; }
      if (!db) { status('local', '本機模式'); return; }
      if (dirty && canEdit) { clearTimeout(pushTimer); push(); }
      subscribe();
    },

    day(key) { return data[key] || []; },
    add(key, text) {
      if (!canEdit) return null;
      const entry = { id: U.newId(), text };
      (data[key] = data[key] || []).push(entry);
      schedulePush();
      emit({ source: 'local', newIds: new Set() });
      return entry;
    },
    update(key, id, text) {
      if (!canEdit) return;
      const arr = data[key] || [];
      const i = arr.findIndex(x => x.id === id);
      if (i === -1) return;
      if (text) arr[i].text = text; else arr.splice(i, 1);
      if (!arr.length) delete data[key];
      schedulePush();
      emit({ source: 'local', newIds: new Set() });
    },
    remove(key, id) { store.update(key, id, ''); },
    merge(obj) {
      if (!canEdit) return;
      const incoming = clean(obj);
      Object.keys(incoming).forEach(k => { data[k] = incoming[k]; });
      schedulePush();
      emit({ source: 'import', newIds: idSet(incoming) });
    },

    // 平坦化、依日期排序的所有事項
    entries() {
      const out = [];
      Object.keys(data).sort().forEach(k => data[k].forEach((x, i) => out.push({ key: k, id: x.id, text: x.text, order: i })));
      return out;
    },
    count() { let n = 0; Object.keys(data).forEach(k => { n += data[k].length; }); return n; },
    monthHasItems(y, m) {
      const prefix = y + '-' + U.pad2(m) + '-';
      return Object.keys(data).some(k => k.startsWith(prefix));
    },

    // #demo 用的示範內容（只存在記憶體，不會寫進快取或雲端）
    demoData() {
      const t = U.today();
      const base = new Date(t.y, t.m - 1, t.d);
      const at = (off) => { const d = new Date(base); d.setDate(d.getDate() + off); return U.dateKey(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
      const sample = [
        [-6, '📚 期中報告交件'], [-2, '🎤 晚上直播・歌回'], [0, '🎤 直播 20:00'], [0, '☕ 打工 13:00–18:00'],
        [1, '📚 研究所資料整理'], [3, '🎨 3D 模型作業'], [5, '☕ 打工'], [8, '🎤 合作直播'],
        [12, '📚 期末網站 Demo'], [15, '🎂 朋友生日'], [21, '✈️ 小旅行'], [30, '📚 研究所報名截止']
      ];
      const out = {};
      sample.forEach(([off, text], i) => { const k = at(off); (out[k] = out[k] || []).push({ id: 'demo-' + i, text }); });
      return out;
    }
  };

  QC.store = store;
})();
