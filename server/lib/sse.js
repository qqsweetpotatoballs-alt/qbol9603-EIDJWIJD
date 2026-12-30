/*
 * 即時更新：Server-Sent Events
 *   伺服器只推送「哪一類資料變了」（posts / comments / messages / logs），不推送內容本身，
 *   瀏覽器收到後再用 /api 重新讀取 —— 所以即時通知裡不會有任何作者資料。
 *   私訊與活動紀錄的通知只送給相關的帳號。
 */
function createHub() {
  const clients = new Set();
  let seq = 0;

  const hb = setInterval(() => {   // 每 20 秒送一次心跳，避免 Render / 瀏覽器把閒置連線切斷
    clients.forEach(c => { try { c.res.write(": ping\n\n"); } catch (e) { clients.delete(c); } });
  }, 20000);
  if (hb.unref) hb.unref();

  function send(c, type) {
    try { c.res.write(`id: ${++seq}\nevent: ${type}\ndata: {}\n\n`); } catch (e) { clients.delete(c); }
  }

  return {
    handler(getUser) {
      return async function (req, res) {
        const user = await getUser(req);
        res.status(200);
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        if (res.flushHeaders) res.flushHeaders();
        res.write("retry: 3000\n\n");                       // 斷線後瀏覽器 3 秒自動重連
        const c = { res, uid: user ? user.uid : null };
        clients.add(c);
        send(c, "ready");
        req.on("close", () => clients.delete(c));
      };
    },
    /* 公開資料變了：通知所有人 */
    publish(type) { clients.forEach(c => send(c, type)); },
    /* 私人資料變了：只通知指定帳號 */
    notify(uids, type) {
      const set = new Set(uids.filter(Boolean));
      clients.forEach(c => { if (c.uid && set.has(c.uid)) send(c, type); });
    },
    get size() { return clients.size; },
    closeAll() { clients.forEach(c => { try { c.res.end(); } catch (e) {} }); clients.clear(); clearInterval(hb); }
  };
}

module.exports = { createHub };
