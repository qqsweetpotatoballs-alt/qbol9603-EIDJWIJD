/*
 * 啟動檔：讀環境變數 → 連 MongoDB → 開始監聽
 *   需要的環境變數（Render 的 Environment 頁面設定；本機開發放在 .env）：
 *     MONGODB_URI     MongoDB Atlas 的連線字串
 *     SESSION_SECRET  一串夠長的隨機文字（用來產生匿名代號）
 *     NODE_ENV        正式環境填 production
 *     PORT            Render 會自動提供
 */
const { connect } = require("./db");
const { createApp } = require("./app");

const production = process.env.NODE_ENV === "production";
const uri = process.env.MONGODB_URI;
const secret = process.env.SESSION_SECRET;

function fatal(msg) { console.error("[startup] " + msg); process.exit(1); }
if (!uri) fatal("缺少環境變數 MONGODB_URI");
if (!secret || secret.length < (production ? 32 : 8)) fatal("SESSION_SECRET 沒有設定或太短（正式環境至少 32 個字元）");

(async () => {
  let conn;
  try { conn = await connect(uri, process.env.MONGODB_DB || "photoshare"); }
  catch (e) { fatal("無法連線到 MongoDB：" + e.message); }   // 只印錯誤原因，不印連線字串
  const app = createApp({ db: conn.db, secret, production });
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, () => console.log(`[startup] PhotoShare 已啟動：port ${port}（${production ? "production" : "development"}）`));
  const stop = async () => {
    console.log("[shutdown] 關閉中…");
    app.locals.hub.closeAll();
    server.close();
    await conn.client.close().catch(() => {});
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
})();
