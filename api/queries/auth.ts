import { and, desc, eq, gt } from "drizzle-orm";
import * as schema from "@db/schema";
import { getDb } from "./connection";

const CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SEC = 60;

/** 生成 6 位数字验证码 */
function generateCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/** 检查是否在冷却期内（防止频繁发送） */
export async function canSendCode(email: string): Promise<boolean> {
  const rows = await getDb()
    .select()
    .from(schema.verificationCodes)
    .where(eq(schema.verificationCodes.email, email))
    .orderBy(desc(schema.verificationCodes.createdAt))
    .limit(1);
  if (rows.length === 0) return true;
  const last = rows[0];
  const elapsed = (Date.now() - last.createdAt.getTime()) / 1000;
  return elapsed > RESEND_COOLDOWN_SEC;
}

/** 创建验证码并返回明文（用于发邮件） */
export async function createVerificationCode(
  email: string,
): Promise<string> {
  const code = generateCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);
  await getDb().insert(schema.verificationCodes).values({
    email,
    code,
    expiresAt,
  });
  return code;
}

/** 验证验证码：未过期 + 未消费 → 标记已消费，返回 true */
export async function consumeVerificationCode(
  email: string,
  code: string,
): Promise<boolean> {
  const now = new Date();
  const rows = await getDb()
    .select()
    .from(schema.verificationCodes)
    .where(
      and(
        eq(schema.verificationCodes.email, email),
        eq(schema.verificationCodes.code, code),
        eq(schema.verificationCodes.consumed, false),
        gt(schema.verificationCodes.expiresAt, now),
      ),
    )
    .orderBy(desc(schema.verificationCodes.createdAt))
    .limit(1);
  if (rows.length === 0) return false;
  await getDb()
    .update(schema.verificationCodes)
    .set({ consumed: true, consumedAt: now })
    .where(eq(schema.verificationCodes.id, rows[0].id));
  return true;
}
