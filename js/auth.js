/* =========================================================
   auth.js — Google 登入閘門（LOGIN.EXE）與頂部使用者資訊
   ========================================================= */
(function () {
  const cfg = QC.config;
  const U = QC.util;
  const $ = (id) => document.getElementById(id);

  function showGate(state, user) {
    const gate = $('gate');
    const title = $('gateTitle');
    const msg = $('gateMsg');
    gate.hidden = false;
    gate.classList.toggle('is-denied', state === 'denied');
    $('googleSignInBtn').hidden = state !== 'signin';
    $('gateSignOutBtn').hidden = state !== 'denied';

    if (state === 'checking') {
      setTitle('身分驗證中…');
      msg.textContent = '';
      QC.ui.boot($('gateBoot'), ['> SYSTEM BOOT ...', '> CHECKING SESSION ...']);
    } else if (state === 'signin') {
      setTitle('請使用 Google 帳號登入');
      msg.textContent = '只有授權的帳號可以開啟這份月曆。';
      QC.ui.boot($('gateBoot'), ['> SYSTEM BOOT ... OK', '> AUTH REQUIRED']);
    } else if (state === 'denied') {
      setTitle('ACCESS DENIED');
      msg.textContent = (user && user.email ? user.email : '這個帳號') + ' 沒有存取權限';
      QC.ui.boot($('gateBoot'), ['> AUTH ... FAILED', '> ERR 403']);
    }

    if (U.hasGsap() && !U.reducedMotion() && !gate.dataset.shown) {
      gate.dataset.shown = '1';
      gsap.from('.gate-win', { y: 60, opacity: 0, duration: 0.45, ease: 'steps(6)' });
    }
  }
  function setTitle(text) {
    const title = $('gateTitle');
    title.textContent = text;
    title.dataset.text = text;
  }

  function hideGate(done) {
    const gate = $('gate');
    if (gate.hidden) { if (done) done(); return; }
    if (U.hasGsap() && !U.reducedMotion()) {
      gsap.to('.gate-win', {
        scaleY: 0.02, duration: 0.3, ease: 'steps(4)',
        onComplete: () => {
          gate.hidden = true;
          delete gate.dataset.shown;
          gsap.set('.gate-win', { clearProps: 'all' });
          if (done) done();
        }
      });
    } else {
      gate.hidden = true;
      if (done) done();
    }
  }

  function showUser(user) {
    const box = $('userBox');
    box.hidden = !user;
    if (!user) return;
    $('userName').textContent = user.displayName || user.email || '';
    const img = $('userAvatar');
    img.alt = (user.displayName || '使用者') + ' 的頭像';
    // 用 Google 頭像；載入失敗就換回 Qbol 頭像
    img.onerror = () => { img.onerror = null; img.src = 'qbol.png'; };
    img.src = user.photoURL || 'qbol.png';
  }

  // 依帳號切換「可編輯 / 唯讀」
  function applyPermission(canEdit) {
    QC.store.setCanEdit(canEdit);
    document.body.classList.toggle('is-readonly', !canEdit);
    $('userRole').hidden = canEdit;
    QC.calendar.update({ source: 'perm', newIds: new Set() });
  }

  function init() {
    // 沒有 Firebase（離線、被擋、或 #demo）→ 不鎖畫面，直接用本機資料
    if (typeof window.firebase === 'undefined' || QC.store.mode === 'demo') {
      $('gate').hidden = true;
      $('signOutBtn').hidden = true;
      return;
    }

    firebase.initializeApp(cfg.firebase);
    const auth = firebase.auth();

    showGate('checking');

    $('googleSignInBtn').addEventListener('click', () => {
      $('gateMsg').textContent = '';
      auth.signInWithPopup(new firebase.auth.GoogleAuthProvider())
        .catch(err => { $('gateMsg').textContent = '登入失敗：' + err.message; });
    });
    $('gateSignOutBtn').addEventListener('click', () => auth.signOut());
    $('signOutBtn').addEventListener('click', () => auth.signOut());

    auth.onAuthStateChanged(user => {
      if (!user) {
        QC.store.disconnect();
        showUser(null);
        QC.ui.setConn('local', '未登入');
        showGate('signin');
        return;
      }
      if (!user.email || !cfg.allowedEmails.includes(user.email)) {
        QC.store.disconnect();
        showUser(null);
        QC.ui.setConn('err', '未授權');
        showGate('denied', user);
        return;
      }
      const canEdit = cfg.editorEmails.includes(user.email);
      applyPermission(canEdit);
      showUser(user);
      hideGate(() => { if (!canEdit) QC.ui.toast('目前是唯讀模式，只能觀看', { tag: 'VIEW' }); });
      QC.store.connect();
    });
  }

  QC.auth = { init };
})();
