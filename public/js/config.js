/*
 * PhotoShare — 網頁設定
 *   資料都來自自己的伺服器（/api），這裡沒有任何金鑰或連線字串。
 */
window.TC = window.TC || {};

TC.config = {
  maxTextLength: 120,   // 投稿文字字數上限（伺服器也會檢查）
  wallSlots: 12,        // 像素頁：走廊牆上的畫框數量
  vortexMax: 36         // 像素頁：漩渦裡最多顯示幾張
};
