import { z } from "zod";
import { and, desc, eq, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  animalStates,
  beijingBadges,
  colorBalls,
  friendships,
  photos,
  userAchievements,
  users,
} from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { checkAndUnlock } from "./achievement-router";
import { getDb } from "./queries/connection";

/* ---------- 常量（与 src/data 保持一致的小抄） ---------- */

const COLOR_ORDER = [
  "red", "orange", "yellow", "green", "cyan", "blue",
  "purple", "pink", "brown", "black", "white", "gray",
] as const;

const COLOR_NAMES: Record<string, string> = {
  red: "樱桃红", orange: "蜜柑橙", yellow: "柠檬黄", green: "抹茶绿",
  cyan: "薄荷青", blue: "晴空蓝", purple: "葡萄紫", pink: "樱花粉",
  brown: "可可棕", black: "墨黑", white: "云朵白", gray: "烟灰",
};

/** animalId → colorId（含隐藏伙伴 kirin） */
const ANIMAL_COLOR: Record<string, string> = {
  fox: "red", redpanda: "red",
  squirrel: "orange", deer: "orange",
  duck: "yellow", hamster: "yellow",
  frog: "green", lizard: "cyan",
  bird: "blue", octopus: "purple",
  flamingo: "pink",
  bear: "brown", hedgehog: "brown", otter: "brown",
  cat: "black", mole: "black",
  rabbit: "white", dog: "white",
  koala: "gray", raccoon: "gray",
  kirin: "gold",
  swift: "black", // 北京行限定伙伴
};

/** 第二批新居民：对应颜色需拍满 10 张才解锁 */
const NEW_ANIMAL_IDS = new Set([
  "redpanda", "deer", "hamster", "hedgehog", "otter", "raccoon", "dog", "mole",
]);

/* ---------- 养成数值 ---------- */

/** 阶段阈值：亲密值 0-4 幼年，5-11 成长，12+ 伙伴 */
export function stageOf(intimacy: number): 0 | 1 | 2 {
  if (intimacy >= 12) return 2;
  if (intimacy >= 5) return 1;
  return 0;
}

/* ---------- 工具 ---------- */

/** UTC → 北京时间日期串 YYYY-MM-DD */
function bjDay(d: Date): string {
  return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 今日幸运色：由 用户id + 日期 决定，每天固定 */
function luckyColorOf(userId: number, day: string): string {
  const dayNum = Number(day.replaceAll("-", ""));
  return COLOR_ORDER[(userId * 31 + dayNum) % COLOR_ORDER.length];
}

/** 彩团命名：1 色「纯纯的X」；2 色「A与B」；3 色以上取前三「A、B与C」 */
function nameBall(top: string[]): string {
  const names = top.map((c) => COLOR_NAMES[c] ?? c);
  if (names.length === 1) return `纯纯的${names[0]}`;
  if (names.length === 2) return `${names[0]}与${names[1]}`;
  return `${names[0]}、${names[1]}与${names[2]}`;
}

/** 来源标签 → 中文名（与 src/data/sourceTags.ts 一致） */
const SOURCE_TAG_NAMES: Record<string, string> = {
  sky: "天空", plant: "植物", food: "食物饮品",
  building: "建筑街道", object: "小物", other: "其他",
};

/**
 * 风味命名：当天打过来源标签的照片 ≥2 且某来源占比过半时，
 * 彩团名带上来源风味，如「天空味的晴空蓝」
 */
function nameBallWithFlavor(
  top: string[],
  dominant: string,
  tags: (string | null)[],
): string {
  const tagged = tags.filter((t): t is string => t !== null && t in SOURCE_TAG_NAMES);
  if (tagged.length >= 2) {
    const counts = new Map<string, number>();
    for (const t of tagged) counts.set(t, (counts.get(t) ?? 0) + 1);
    const [topTag, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (n / tagged.length >= 0.5) {
      return `${SOURCE_TAG_NAMES[topTag]}味的${COLOR_NAMES[dominant] ?? dominant}`;
    }
  }
  return nameBall(top);
}

interface BallColorsItem { colorId: string; weight: number }

function parseColors(json: string): BallColorsItem[] {
  try {
    const arr = JSON.parse(json) as BallColorsItem[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function ballDto(b: typeof colorBalls.$inferSelect) {
  return {
    id: b.id,
    day: b.day,
    name: b.name,
    colors: parseColors(b.colors),
    dominant: b.dominant,
    source: b.source as "walk" | "gift",
    fromName: b.fromName,
    lucky: b.lucky === 1,
    fedAnimalId: b.fedAnimalId,
    createdAt: b.createdAt,
  };
}

export const ballRouter = createRouter({
  /** 彩团总览：今日状态 + 幸运色任务 + 未喂库存 + 养成状态 */
  status: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const uid = ctx.user.id;
    const today = bjDay(new Date());

    const [ph, balls, states] = await Promise.all([
      db
        .select({ colorId: photos.colorId, takenAt: photos.takenAt })
        .from(photos)
        .where(and(eq(photos.userId, uid), isNull(photos.deletedAt))),
      db
        .select()
        .from(colorBalls)
        .where(eq(colorBalls.userId, uid))
        .orderBy(desc(colorBalls.id)),
      db.select().from(animalStates).where(eq(animalStates.userId, uid)),
    ]);

    const todayPhotos = ph.filter((p) => bjDay(new Date(p.takenAt)) === today);
    const luckyColor = luckyColorOf(uid, today);
    const luckyGoal = 3;
    const luckyProgress = todayPhotos.filter((p) => p.colorId === luckyColor).length;

    const todayBall = balls.find((b) => b.day === today && b.source === "walk") ?? null;

    return {
      todayPhotoCount: todayPhotos.length,
      todayColorKinds: new Set(todayPhotos.map((p) => p.colorId)).size,
      canGenerate: todayPhotos.length > 0 && !todayBall,
      todayBall: todayBall ? ballDto(todayBall) : null,
      lucky: {
        colorId: luckyColor,
        colorName: COLOR_NAMES[luckyColor],
        progress: Math.min(luckyProgress, luckyGoal),
        goal: luckyGoal,
        done: luckyProgress >= luckyGoal,
      },
      unfedBalls: balls.filter((b) => b.fedAnimalId === null).map(ballDto),
      ballCount: balls.length,
      /** animalId → { intimacy, stage } */
      care: Object.fromEntries(
        states.map((s) => [s.animalId, { intimacy: s.intimacy, stage: stageOf(s.intimacy) }]),
      ),
    };
  }),

  /** 凝结今日彩团（一天一颗，幂等；完成幸运色任务则凝结幸运彩团） */
  generate: authedQuery.mutation(async ({ ctx }) => {
    const db = getDb();
    const uid = ctx.user.id;
    const today = bjDay(new Date());

    const [existing] = await db
      .select()
      .from(colorBalls)
      .where(
        and(
          eq(colorBalls.userId, uid),
          eq(colorBalls.day, today),
          eq(colorBalls.source, "walk"),
        ),
      )
      .limit(1);
    if (existing) return { ball: ballDto(existing), already: true };

    const ph = await db
      .select({ colorId: photos.colorId, takenAt: photos.takenAt, sourceTag: photos.sourceTag })
      .from(photos)
      .where(and(eq(photos.userId, uid), isNull(photos.deletedAt)));
    const todayPhotos = ph.filter((p) => bjDay(new Date(p.takenAt)) === today);
    if (todayPhotos.length === 0) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "今天还没有拍到颜色，先去散步吧" });
    }

    const counts = new Map<string, number>();
    for (const p of todayPhotos) counts.set(p.colorId, (counts.get(p.colorId) ?? 0) + 1);
    const total = todayPhotos.length;
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const colors: BallColorsItem[] = sorted.map(([colorId, n]) => ({
      colorId,
      weight: Math.round((n / total) * 100) / 100,
    }));

    const luckyColor = luckyColorOf(uid, today);
    const lucky = (counts.get(luckyColor) ?? 0) >= 3 ? 1 : 0;

    const [row] = await db.insert(colorBalls).values({
      userId: uid,
      day: today,
      name: nameBallWithFlavor(
        sorted.slice(0, 3).map(([c]) => c),
        sorted[0][0],
        todayPhotos.map((p) => p.sourceTag),
      ),
      colors: JSON.stringify(colors),
      dominant: sorted[0][0],
      source: "walk",
      lucky,
    });
    const [created] = await db
      .select()
      .from(colorBalls)
      .where(eq(colorBalls.id, row.insertId));
    const newAchievements = await checkAndUnlock(uid);
    return { ball: ballDto(created), already: false, newAchievements };
  }),

  /** 来源统计：每种颜色最常来自哪里（取前 3 条洞察） */
  sourceInsights: authedQuery.query(async ({ ctx }) => {
    const ph = await getDb()
      .select({ colorId: photos.colorId, sourceTag: photos.sourceTag })
      .from(photos)
      .where(and(eq(photos.userId, ctx.user.id), isNull(photos.deletedAt)));

    /* colorId → tag → count，取每色最高 */
    const byColor = new Map<string, Map<string, number>>();
    let taggedTotal = 0;
    for (const p of ph) {
      if (!p.sourceTag || !(p.sourceTag in SOURCE_TAG_NAMES)) continue;
      taggedTotal += 1;
      if (!byColor.has(p.colorId)) byColor.set(p.colorId, new Map());
      const m = byColor.get(p.colorId)!;
      m.set(p.sourceTag, (m.get(p.sourceTag) ?? 0) + 1);
    }
    const insights = [...byColor.entries()]
      .map(([colorId, m]) => {
        const [tagId, count] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
        return {
          colorId,
          colorName: COLOR_NAMES[colorId] ?? colorId,
          tagId,
          tagName: SOURCE_TAG_NAMES[tagId],
          count,
        };
      })
      .filter((i) => i.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
    return { taggedTotal, insights };
  }),

  /** 彩团册：我的全部彩团（含已喂/获赠记录） */
  list: authedQuery.query(async ({ ctx }) => {
    const rows = await getDb()
      .select()
      .from(colorBalls)
      .where(eq(colorBalls.userId, ctx.user.id))
      .orderBy(desc(colorBalls.id))
      .limit(100);
    return rows.map(ballDto);
  }),

  /** 喂养：彩团喂给动物（同色加成 ×2，幸运彩团再 ×2） */
  feed: authedQuery
    .input(z.object({ ballId: z.number(), animalId: z.string().max(24) }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const uid = ctx.user.id;

      const [ball] = await db
        .select()
        .from(colorBalls)
        .where(and(eq(colorBalls.id, input.ballId), eq(colorBalls.userId, uid)))
        .limit(1);
      if (!ball) throw new TRPCError({ code: "NOT_FOUND", message: "彩团不存在" });
      if (ball.fedAnimalId) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "这颗彩团已经喂过啦" });
      }

      const animalColor = ANIMAL_COLOR[input.animalId];
      if (!animalColor) throw new TRPCError({ code: "BAD_REQUEST", message: "不认识的伙伴" });

      /* 解锁校验：kirin 看成就；swift 看北京行大满贯；新居民 10 张；基础 1 张 */
      if (input.animalId === "swift") {
        const [badge] = await db
          .select({ id: beijingBadges.id })
          .from(beijingBadges)
          .where(and(eq(beijingBadges.userId, uid), eq(beijingBadges.badgeId, "fangcun")))
          .limit(1);
        if (!badge) throw new TRPCError({ code: "FORBIDDEN", message: "集齐四页北京诗笺后，小雨燕才会到来" });
      } else if (input.animalId === "kirin") {
        const [ach] = await db
          .select({ id: userAchievements.id })
          .from(userAchievements)
          .where(
            and(
              eq(userAchievements.userId, uid),
              eq(userAchievements.achievementId, "animals-all"),
            ),
          )
          .limit(1);
        if (!ach) throw new TRPCError({ code: "FORBIDDEN", message: "传说伙伴还未降临" });
      } else {
        const need = NEW_ANIMAL_IDS.has(input.animalId) ? 10 : 1;
        const ph = await db
          .select({ colorId: photos.colorId })
          .from(photos)
          .where(and(eq(photos.userId, uid), isNull(photos.deletedAt)));
        const count = ph.filter((p) => p.colorId === animalColor).length;
        if (count < need) {
          throw new TRPCError({ code: "FORBIDDEN", message: "这只伙伴还没解锁，先去收集它的颜色吧" });
        }
      }

      /* 亲密值：基础 +1；彩团主导色=动物颜色 +2；幸运彩团 ×2 */
      const sameColor = ball.dominant === animalColor;
      const gain = (sameColor ? 2 : 1) * (ball.lucky === 1 ? 2 : 1);

      const [st] = await db
        .select()
        .from(animalStates)
        .where(and(eq(animalStates.userId, uid), eq(animalStates.animalId, input.animalId)))
        .limit(1);
      const intimacy = (st?.intimacy ?? 0) + gain;
      if (st) {
        await db
          .update(animalStates)
          .set({ intimacy })
          .where(eq(animalStates.id, st.id));
      } else {
        await db
          .insert(animalStates)
          .values({ userId: uid, animalId: input.animalId, intimacy: gain });
      }

      await db
        .update(colorBalls)
        .set({ fedAnimalId: input.animalId, fedAt: new Date() })
        .where(eq(colorBalls.id, ball.id));

      const newAchievements = await checkAndUnlock(uid);
      return {
        gain,
        intimacy,
        stage: stageOf(intimacy),
        stageUp: stageOf(intimacy) > stageOf(intimacy - gain),
        newAchievements,
      };
    }),

  /** 赠送：把彩团复刻一份送给好友（自己保留原件） */
  gift: authedQuery
    .input(z.object({ ballId: z.number(), toUserId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const uid = ctx.user.id;

      const [ball] = await db
        .select()
        .from(colorBalls)
        .where(and(eq(colorBalls.id, input.ballId), eq(colorBalls.userId, uid)))
        .limit(1);
      if (!ball) throw new TRPCError({ code: "NOT_FOUND", message: "彩团不存在" });

      /* 必须是好友 */
      const [rel] = await db
        .select({ id: friendships.id })
        .from(friendships)
        .where(and(eq(friendships.userId, uid), eq(friendships.friendId, input.toUserId)))
        .limit(1);
      if (!rel) throw new TRPCError({ code: "FORBIDDEN", message: "只能送给好友哦" });

      const [to] = await db.select().from(users).where(eq(users.id, input.toUserId)).limit(1);
      if (!to) throw new TRPCError({ code: "NOT_FOUND", message: "对方不存在" });

      await db.insert(colorBalls).values({
        userId: input.toUserId,
        day: ball.day,
        name: ball.name,
        colors: ball.colors,
        dominant: ball.dominant,
        source: "gift",
        fromUserId: uid,
        fromName: ctx.user.name?.trim() || "色彩捕捉者",
        lucky: ball.lucky,
      });
      return { ok: true, toName: to.name?.trim() || "伙伴" };
    }),
});
