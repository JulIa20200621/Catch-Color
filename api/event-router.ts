import { and, eq } from "drizzle-orm";
import {
  BEIJING_BADGES,
  BEIJING_THEMES,
  inBeijing,
  matchThemeColors,
  objectOf,
  themeOf,
  type BeijingBadge,
} from "@contracts/beijing";
import { beijingBadges, beijingProgress } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { getDb } from "./queries/connection";

interface ProgressRow {
  id: number;
  themeId: number;
  colors: string[];
  objects: string[];
  done: boolean;
}

async function loadProgress(userId: number): Promise<ProgressRow[]> {
  const rows = await getDb()
    .select()
    .from(beijingProgress)
    .where(eq(beijingProgress.userId, userId));
  return rows.map((r) => ({
    id: r.id,
    themeId: r.themeId,
    colors: JSON.parse(r.colors) as string[],
    objects: JSON.parse(r.objects) as string[],
    done: r.done === 1,
  }));
}

async function saveProgress(userId: number, p: ProgressRow): Promise<void> {
  const db = getDb();
  if (p.id > 0) {
    await db
      .update(beijingProgress)
      .set({ colors: JSON.stringify(p.colors), objects: JSON.stringify(p.objects), done: p.done ? 1 : 0 })
      .where(eq(beijingProgress.id, p.id));
  } else {
    const [r] = await db.insert(beijingProgress).values({
      userId,
      themeId: p.themeId,
      colors: JSON.stringify(p.colors),
      objects: JSON.stringify(p.objects),
      done: p.done ? 1 : 0,
    });
    p.id = r.insertId;
  }
}

/** 解锁徽章（幂等），返回本次新解锁的 */
async function unlockBadges(userId: number, ids: string[]): Promise<BeijingBadge[]> {
  const db = getDb();
  const existing = new Set(
    (await db.select({ badgeId: beijingBadges.badgeId }).from(beijingBadges).where(eq(beijingBadges.userId, userId))).map(
      (r) => r.badgeId,
    ),
  );
  const fresh: BeijingBadge[] = [];
  for (const id of ids) {
    if (existing.has(id)) continue;
    const def = BEIJING_BADGES.find((b) => b.id === id);
    if (!def) continue;
    await db.insert(beijingBadges).values({ userId, badgeId: id });
    existing.add(id);
    fresh.push(def);
  }
  return fresh;
}

export interface BeijingSettleResult {
  newColors: { themeId: number; themeTitle: string; colorKey: string; colorName: string }[];
  themeDone: { themeId: number; themeTitle: string }[];
  newObjects: { themeId: number; objectKey: string; objectName: string; sticker: string }[];
  newBadges: BeijingBadge[];
}

/**
 * 拍照结算钩子：命中主题色 → 计入进度；黄昏彩蛋；主题物手动标记（北京围栏内）。
 * 在 photos.create 里调用。
 */
export async function settleBeijingEvent(
  userId: number,
  photo: { colorHex: string; takenAt: Date; lat?: number | null; lng?: number | null; beijingObject?: string | null },
): Promise<BeijingSettleResult> {
  const result: BeijingSettleResult = { newColors: [], themeDone: [], newObjects: [], newBadges: [] };

  const hits = matchThemeColors(photo.colorHex);
  const progress = await loadProgress(userId);
  const rowOf = (themeId: number): ProgressRow =>
    progress.find((p) => p.themeId === themeId) ?? { id: 0, themeId, colors: [], objects: [], done: false };

  const badgeQueue: string[] = [];

  /* 主题色收集 */
  const touched = new Set<number>();
  for (const { theme, color } of hits) {
    const row = rowOf(theme.id);
    if (!progress.includes(row)) progress.push(row);
    if (!row.colors.includes(color.key)) {
      row.colors.push(color.key);
      result.newColors.push({ themeId: theme.id, themeTitle: theme.title, colorKey: color.key, colorName: color.name });
    }
    touched.add(theme.id);
  }

  /* 主题完成判定 + 徽章 */
  for (const themeId of touched) {
    const theme = themeOf(themeId);
    const row = rowOf(themeId);
    if (!row.done && theme.colors.every((c) => row.colors.includes(c.key))) {
      row.done = true;
      result.themeDone.push({ themeId, themeTitle: theme.title });
      if (theme.badgeId) badgeQueue.push(theme.badgeId);
      /* 红墙·初遇：首个完成的主题 */
      const wasFirst = progress.filter((p) => p.done && p.themeId !== themeId).length === 0;
      if (wasFirst) badgeQueue.push("chuyu");
      /* 方寸·北京：全部完成 */
      if (BEIJING_THEMES.every((t) => rowOf(t.id).done)) {
        badgeQueue.push("fangcun");
      }
    }
  }

  /* 金辉·黄昏：北京时间 17-19 点拍到晚霞红/琉璃金 */
  const bjHour = new Date(photo.takenAt.getTime() + 8 * 3600 * 1000).getUTCHours();
  if (bjHour >= 17 && bjHour < 19 && hits.some((h) => h.color.key === "sunsetRed" || h.color.key === "glazeGold")) {
    badgeQueue.push("huanghun");
  }

  /* 主题物手动标记：仅北京围栏内 */
  if (photo.beijingObject && inBeijing(photo.lat, photo.lng)) {
    const theme = BEIJING_THEMES.find((t) => t.objects.some((o) => o.key === photo.beijingObject));
    if (theme && hits.some((h) => h.theme.id === theme.id)) {
      const row = rowOf(theme.id);
      if (!progress.includes(row)) progress.push(row);
      if (!row.objects.includes(photo.beijingObject)) {
        row.objects.push(photo.beijingObject);
        const obj = objectOf(theme.id, photo.beijingObject)!;
        result.newObjects.push({ themeId: theme.id, objectKey: obj.key, objectName: obj.name, sticker: obj.sticker });
      }
      touched.add(theme.id);
    }
  }

  /* 落库 */
  for (const themeId of touched) {
    await saveProgress(userId, rowOf(themeId));
  }
  result.newBadges = await unlockBadges(userId, badgeQueue);
  return result;
}

export const eventRouter = createRouter({
  /** 北京行活动总览：四主题进度 + 徽章 + 雨燕解锁 */
  beijingStatus: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const uid = ctx.user.id;
    const [progress, badges] = await Promise.all([
      loadProgress(uid),
      db.select({ badgeId: beijingBadges.badgeId }).from(beijingBadges).where(eq(beijingBadges.userId, uid)),
    ]);
    const badgeIds = badges.map((b) => b.badgeId);
    return {
      themes: BEIJING_THEMES.map((t) => {
        const row = progress.find((p) => p.themeId === t.id);
        return {
          themeId: t.id,
          colors: row?.colors ?? [],
          objects: row?.objects ?? [],
          done: row?.done ?? false,
        };
      }),
      badges: badgeIds,
      doneCount: progress.filter((p) => p.done).length,
      swiftUnlocked: badgeIds.includes("fangcun"),
    };
  }),
});
