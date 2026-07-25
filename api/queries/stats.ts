import { and, eq, isNull } from "drizzle-orm";
import { photos } from "@db/schema";
import { getDb } from "./connection";

const pad = (n: number) => String(n).padStart(2, "0");
const fmtDay = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export interface UserStats {
  todayColors: number;
  colorKinds: number;
  total: number;
  streak: number;
}

/**
 * 某个用户的真实统计：今日颜色数 / 累计颜色种类 / 照片总数 / 连续散步天数
 * （均排除回收站照片 deletedAt 非空的行）
 */
export async function statsOf(userId: number): Promise<UserStats> {
  const rows = await getDb()
    .select({ colorId: photos.colorId, takenAt: photos.takenAt })
    .from(photos)
    .where(and(eq(photos.userId, userId), isNull(photos.deletedAt)));

  return computeStatsFromRows(rows);
}

/**
 * 从已查出的照片行（colorId + takenAt）计算统计，避免重复查询。
 * 用于 globalRanking 等批量场景：一次查全部照片，内存分组计算。
 */
export function computeStatsFromRows(
  rows: { colorId: string; takenAt: Date }[],
): UserStats {
  const today = fmtDay(new Date());
  const days = new Set(rows.map((r) => fmtDay(new Date(r.takenAt))));
  const todayColors = new Set(
    rows
      .filter((r) => fmtDay(new Date(r.takenAt)) === today)
      .map((r) => r.colorId),
  ).size;
  const colorKinds = new Set(rows.map((r) => r.colorId)).size;

  let streak = 0;
  const d = new Date();
  if (!days.has(fmtDay(d))) d.setDate(d.getDate() - 1); // 今天还没拍，从昨天往前算
  while (days.has(fmtDay(d))) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }

  return { todayColors, colorKinds, total: rows.length, streak };
}

export { fmtDay };
