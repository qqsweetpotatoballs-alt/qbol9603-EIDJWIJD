/* =========================================================
   config.js — Firebase 設定與網站參數
   ※ 白名單要跟 Firestore Security Rules 裡的一致
   ========================================================= */
window.QC = window.QC || {};

QC.config = {
  firebase: {
    apiKey: 'AIzaSyAsY6WdQW0FdetGcz15LOCcF2pcdR8asTo',
    authDomain: 'qbol-calendar.firebaseapp.com',
    projectId: 'qbol-calendar'
  },

  // 允許登入（可以觀看）的 Google 帳號
  allowedEmails: [
    'qqsweetpotatoballs@gmail.com',
    'nayukishiro9603@gmail.com',
    'tccpsa.winnie@gmail.com',
    'enmeisuiin@gmail.com'
  ],

  // 可以編輯的帳號（其他人只能看）— 要跟 Firestore Rules 的 isOwner() 一致
  editorEmails: [
    'qqsweetpotatoballs@gmail.com'
  ],

  // 月曆資料所在的 Firestore 文件（跟 Cowork 的 Calendar Dashboard 共用，格式不能改）
  // 欄位：payload = JSON 字串 { "YYYY-MM-DD": [{ id, text }] }，updatedAt = 毫秒時間戳
  docPath: 'calendarApp/sharedData',

  // 這台裝置的本機快取（沿用舊版的 key，舊資料可以直接讀到）
  localCacheKey: 'standaloneCalendarData_v1',

  // 右側 emoji 欄的手動調整（本機快取的 key；雲端存在同一份文件的 emojiBar 欄位）
  emojiCacheKey: 'qcEmojiBar_v1',

  // 編輯後多久寫回雲端（毫秒）
  pushDelay: 500,

  // 走廊牆上最多掛幾個畫框
  corridorFrames: 10,

  // 時間軸每次顯示幾筆
  timelinePageSize: 40
};
