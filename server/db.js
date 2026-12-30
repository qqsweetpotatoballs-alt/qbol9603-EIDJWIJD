/*
 * MongoDB 連線（官方 driver）與索引
 */
const { MongoClient } = require("mongodb");

async function connect(uri, dbName) {
  const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db(dbName || undefined);
  await db.command({ ping: 1 });
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),   // 過期的登入狀態自動刪除
    db.collection("sessions").createIndex({ uid: 1 }),
    db.collection("posts").createIndex({ createdAt: -1 }),
    db.collection("comments").createIndex({ createdAt: -1 }),
    db.collection("comments").createIndex({ postId: 1 }),
    db.collection("messages").createIndex({ toId: 1, createdAt: -1 }),
    db.collection("messages").createIndex({ fromId: 1, createdAt: -1 }),
    db.collection("logs").createIndex({ uid: 1, at: -1 })
  ]);
  return { client, db };
}

module.exports = { connect };
