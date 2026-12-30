/* 進入點：先接上資料庫，再啟動畫面與動畫，最後把即時資料接到各個區塊 */
(function () {
  let lastPosts = [];
  async function start() {
    TC.ui.init();
    TC.corridor.init();
    TC.vortex.init();
    TC.board.init();
    TC.places.init();
    try {
      await TC.data.init();
    } catch (e) {
      console.error(e);
      TC.ui.toast("無法連線到伺服器，請稍後再試", "bad");
      return;
    }
    TC.ui.setLive();
    TC.data.on("auth", user => {
      TC.ui.onAuth(user);
      TC.vortex.render(lastPosts);
      TC.board.refresh();          // 「我的投稿」標記與編輯按鈕跟著登入狀態變
    });
    TC.data.on("logs", logs => TC.ui.onLogs(logs));
    TC.data.on("comments", list => TC.ui.onComments(list));
    TC.data.on("messages", list => { TC.board.setMessages(list); TC.ui.onMessages(list); });
    TC.data.on("posts", posts => {
      lastPosts = posts;
      TC.corridor.render(posts);   // 第一頁：走廊牆上的畫框
      TC.vortex.render(posts);     // 第二頁：投稿漩渦
      TC.board.render(posts);      // 第四頁：留言板卡片
      TC.places.render(posts);     // 第三頁：同地時光
      TC.ui.onPosts(posts);        // 提示、我的紀錄
    });
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
