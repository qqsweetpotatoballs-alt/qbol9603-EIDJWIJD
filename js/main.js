/* =========================================================
   main.js — 啟動與資料串接
   資料一有變化（本機編輯 / 其他裝置即時更新 / 匯入），三個頁面同時更新
   ========================================================= */
(function () {
  const U = QC.util;

  if (U.hasGsap()) {
    gsap.registerPlugin(ScrollTrigger);
    // 手機網址列伸縮不要一直重算
    ScrollTrigger.config({ ignoreMobileResize: true });
  }

  QC.ui.prepToast();
  QC.store.onStatus(QC.ui.setConn);

  let ready = false;
  QC.store.onChange(info => {
    if (!ready) return;
    QC.corridor.update(info);
    QC.calendar.update(info);
    QC.timeline.update(info);
    QC.emoji.update();
    if (info.source === 'remote') {
      const n = info.newIds.size;
      QC.ui.toast(n ? '其他裝置新增了 ' + n + ' 筆事項' : '其他裝置更新了月曆', { tag: 'NEW!' });
    }
  });

  QC.store.init();           // 先用本機快取畫出來
  QC.background.init();
  QC.corridor.init();
  QC.calendar.init();
  QC.timeline.init();
  QC.emoji.init();
  QC.ui.initTabs();
  QC.ui.initReveal();
  QC.ui.initBackup();
  ready = true;

  QC.auth.init();            // 登入後才開始即時同步

  // 字型載入完成後，版面高度可能改變
  if (document.fonts && U.hasGsap()) document.fonts.ready.then(() => ScrollTrigger.refresh());
})();
