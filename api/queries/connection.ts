import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { env } from "../lib/env";
import * as schema from "@db/schema";
import * as relations from "@db/relations";

const fullSchema = { ...schema, ...relations };

/**
 * 创建 mysql2 连接池。
 * 关键：在每个连接上执行 SET time_zone='+00:00'，使 CURRENT_TIMESTAMP 返回 UTC。
 * Drizzle 的 timestamp 列 mapFromDriverValue 会给值追加 "+0000"（按 UTC 解析），
 * 若 MySQL session 时区非 UTC（如默认 SYSTEM=Asia/Shanghai），会导致
 * createdAt 被解析为比实际晚 8 小时，canSendCode 的 elapsed 变为负数 → 永远 429。
 */
const pool = mysql.createPool(env.databaseUrl);
pool.on("connection", (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

let instance: ReturnType<typeof drizzle<typeof fullSchema>>;

export function getDb() {
  if (!instance) {
    instance = drizzle(pool, {
      mode: "default",
      schema: fullSchema,
    });
  }
  return instance;
}
