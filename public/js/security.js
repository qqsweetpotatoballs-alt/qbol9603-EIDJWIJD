/*
 * 安全防護（最先載入）
 * 防點擊劫持（Clickjacking）：GitHub Pages 不能自訂 X-Frame-Options 標頭，
 * 所以改用程式判斷：如果這個網站被別的網頁用 <iframe> 包起來，就不顯示內容並嘗試跳出框架。
 */
(function () {
  if (window.top === window.self) return;
  document.documentElement.style.display = "none";
  try { window.top.location.replace(window.self.location.href); } catch (e) { /* 跨網域無法跳出時，至少保持不顯示 */ }
})();
