import { and, eq, isNull, or } from "drizzle-orm";
import {
  animalStates,
  bingos,
  colorBalls,
  friendships,
  likes,
  photos,
  pkBattles,
  posts,
  trackPoints,
  userAchievements,
} from "@db/schema";
import {
  ACHIEVEMENTS,
  RARE_COLORS,
  hexToHsl,
  type AchievementDef,
} from "@contracts/achievements";
import { authedQuery, createRouter } from "./middleware";
import { getDb } from "./queries/connection";

/* ---------- 统计模型 ---------- */

interface AchStats {
  totalPhotos: number;
  colorCounts: Record<string, number>;
  distinctHex: number;
  colorKinds12: number; // 12 主色系齐全数
  walkDays: number;
  nightPhotos: number;
  skyPhotos: number;
  rareKinds: number;
  rainbowDay: boolean;
  animalsUnlocked: number;
  pkFinished: number;
  pkWins: number;
  pkBestBuddy: number;
  pkDistinctOpponents: number;
  friendsCount: number;
  postLikes: number;
  bingoPublished: number;
  distanceKm: number;
  cityCells: number;
  ballsGenerated: number; // 凝结的彩团数（散步来源）
  feedsDone: number; // 喂养次数
  partnerStageCount: number; // 达到「伙伴期」的动物数
}

const TWELVE = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink', 'brown', 'black', 'white', 'gray'];

/** UTC 时间 → 北京时间各部分（用户主要在国内） */
function bjParts(d: Date) {
  const t = new Date(d.getTime() + 8 * 3600 * 1000);
  return { day: t.toISOString().slice(0, 10), hour: t.getUTCHours() };
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** 全量统计（成就判定用） */
async function computeStats(userId: number): Promise<AchStats> {
  const db = getDb();
  const [ph, tp, fr, pk, myPosts, myLikes, myBingos, myBalls, myStates] = await Promise.all([
    db
      .select({
        colorId: photos.colorId,
        colorHex: photos.colorHex,
        takenAt: photos.takenAt,
        lat: photos.lat,
        lng: photos.lng,
        isSky: photos.isSky,
      })
      .from(photos)
      .where(and(eq(photos.userId, userId), isNull(photos.deletedAt))),
    db
      .select({ lat: trackPoints.lat, lng: trackPoints.lng, takenAt: trackPoints.takenAt })
      .from(trackPoints)
      .where(eq(trackPoints.userId, userId)),
    db
      .select({ friendId: friendships.friendId })
      .from(friendships)
      .where(eq(friendships.userId, userId)),
    db
      .select()
      .from(pkBattles)
      .where(
        and(
          or(eq(pkBattles.userA, userId), eq(pkBattles.userB, userId)),
          eq(pkBattles.status, "finished"),
        ),
      ),
    db
      .select({ baseLikes: posts.baseLikes, id: posts.id })
      .from(posts)
      .where(eq(posts.userId, userId)),
    db
      .select({ id: likes.id })
      .from(likes)
      .innerJoin(posts, eq(likes.postId, posts.id))
      .where(eq(posts.userId, userId)),
    db
      .select({ id: bingos.id })
      .from(bingos)
      .where(and(eq(bingos.userId, userId), eq(bingos.status, "published"))),
    db
      .select({ source: colorBalls.source, fedAnimalId: colorBalls.fedAnimalId })
      .from(colorBalls)
      .where(eq(colorBalls.userId, userId)),
    db
      .select({ intimacy: animalStates.intimacy })
      .from(animalStates)
      .where(eq(animalStates.userId, userId)),
  ]);

  /* 照片维度 */
  const colorCounts: Record<string, number> = {};
  const hexes = new Set<string>();
  const days = new Set<string>();
  const rareKeys = new Set<string>();
  const cityGrid = new Set<string>();
  const dayColors = new Map<string, Set<string>>();
  let nightPhotos = 0;
  let skyPhotos = 0;

  for (const p of ph) {
    colorCounts[p.colorId] = (colorCounts[p.colorId] ?? 0) + 1;
    hexes.add(p.colorHex.toLowerCase());
    const { day, hour } = bjParts(p.takenAt);
    days.add(day);
    if (hour >= 21 || hour < 5) nightPhotos += 1;
    if (p.isSky) skyPhotos += 1;
    const [h, s, l] = hexToHsl(p.colorHex);
    for (const rc of RARE_COLORS) if (rc.test(h, s, l)) rareKeys.add(rc.key);
    if (p.lat != null && p.lng != null) {
      cityGrid.add(`${Math.round(p.lat * 2) / 2},${Math.round(p.lng * 2) / 2}`); // 0.5°≈55km 城市格
    }
    if (!dayColors.has(day)) dayColors.set(day, new Set());
    dayColors.get(day)!.add(p.colorId);
  }

  const RAINBOW = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
  const rainbowDay = [...dayColors.values()].some((set) => RAINBOW.every((c) => set.has(c)));

  /* 动物解锁数（基础 12 只 1 张/色；新 8 只 10 张/色，棕系占 2 只） */
  const cc = colorCounts;
  const baseUnlocked = TWELVE.filter((c) => (cc[c] ?? 0) >= 1).length;
  const newUnlocked =
    ((cc.red ?? 0) >= 10 ? 1 : 0) +
    ((cc.orange ?? 0) >= 10 ? 1 : 0) +
    ((cc.yellow ?? 0) >= 10 ? 1 : 0) +
    ((cc.brown ?? 0) >= 10 ? 2 : 0) +
    ((cc.gray ?? 0) >= 10 ? 1 : 0) +
    ((cc.white ?? 0) >= 10 ? 1 : 0) +
    ((cc.black ?? 0) >= 10 ? 1 : 0);

  /* PK 维度 */
  const oppCounts = new Map<number, number>();
  let pkWins = 0;
  for (const b of pk) {
    const opp = b.userA === userId ? b.userB : b.userA;
    oppCounts.set(opp, (oppCounts.get(opp) ?? 0) + 1);
    if (b.winnerId === userId) pkWins += 1;
  }

  /* 轨迹里程（按天分段，单段跳跃 >500m 视为漂移/跨天连线，跳过） */
  const byDay = new Map<string, { lat: number; lng: number }[]>();
  for (const p of tp) {
    const { day } = bjParts(p.takenAt);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day)!.push({ lat: p.lat, lng: p.lng });
  }
  let distanceKm = 0;
  for (const pts of byDay.values()) {
    for (let i = 1; i < pts.length; i++) {
      const d = haversineKm(pts[i - 1], pts[i]);
      if (d < 0.5) distanceKm += d;
    }
  }

  return {
    totalPhotos: ph.length,
    colorCounts,
    distinctHex: hexes.size,
    colorKinds12: baseUnlocked,
    walkDays: days.size,
    nightPhotos,
    skyPhotos,
    rareKinds: rareKeys.size,
    rainbowDay,
    animalsUnlocked: baseUnlocked + newUnlocked,
    pkFinished: pk.length,
    pkWins,
    pkBestBuddy: oppCounts.size ? Math.max(...oppCounts.values()) : 0,
    pkDistinctOpponents: oppCounts.size,
    friendsCount: fr.length,
    postLikes: myPosts.reduce((s, p) => s + p.baseLikes, 0) + myLikes.length,
    bingoPublished: myBingos.length,
    distanceKm: Math.round(distanceKm * 10) / 10,
    cityCells: cityGrid.size,
    ballsGenerated: myBalls.filter((b) => b.source === "walk").length,
    feedsDone: myBalls.filter((b) => b.fedAnimalId !== null).length,
    partnerStageCount: myStates.filter((s) => s.intimacy >= 12).length,
  };
}

/** 每个成就的当前进度值 */
function progressOf(a: AchievementDef, s: AchStats): number {
  switch (a.id) {
    case 'first-photo':
    case 'photos-10':
    case 'photos-20':
    case 'photos-50':
    case 'photos-1000':
      return s.totalPhotos;
    case 'first-animal':
    case 'animals-5':
    case 'animals-all':
      return s.animalsUnlocked;
    case 'walk-7':
    case 'walk-30':
      return s.walkDays;
    case 'red-20':
      return s.colorCounts.red ?? 0;
    case 'blue-20':
      return s.colorCounts.blue ?? 0;
    case 'green-20':
      return s.colorCounts.green ?? 0;
    case 'yellow-20':
      return s.colorCounts.yellow ?? 0;
    case 'palette-15':
    case 'palette-50':
      return s.distinctHex;
    case 'rainbow-day':
      return s.rainbowDay ? 1 : 0;
    case 'rare-5':
      return s.rareKinds;
    case 'night-10':
      return s.nightPhotos;
    case 'pk-first':
      return s.pkFinished;
    case 'pk-win-10':
    case 'pk-win-30':
      return s.pkWins;
    case 'buddy-5':
      return s.pkBestBuddy;
    case 'squad-3':
      return s.pkDistinctOpponents;
    case 'friends-10':
      return s.friendsCount;
    case 'likes-100':
      return s.postLikes;
    case 'events-3':
      return s.bingoPublished;
    case 'distance-100':
      return s.distanceKm;
    case 'cities-10':
      return s.cityCells;
    case 'palette-all':
      return s.colorKinds12;
    case 'sky-first':
      return s.skyPhotos;
    case 'ball-first':
      return s.ballsGenerated;
    case 'feed-first':
    case 'feed-10':
      return s.feedsDone;
    case 'stage-partner':
      return s.partnerStageCount;
    default:
      return 0;
  }
}

/**
 * 检查并解锁成就（幂等）：返回本次新解锁的成就列表。
 * 拍照 / PK 结束 / 加好友 / 点赞 / 活动发布后调用。
 */
export async function checkAndUnlock(userId: number): Promise<AchievementDef[]> {
  const db = getDb();
  const stats = await computeStats(userId);
  const rows = await db
    .select({ achievementId: userAchievements.achievementId })
    .from(userAchievements)
    .where(eq(userAchievements.userId, userId));
  const has = new Set(rows.map((r) => r.achievementId));
  const newly: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (!has.has(a.id) && progressOf(a, stats) >= a.goal) {
      try {
        await db.insert(userAchievements).values({ userId, achievementId: a.id });
        newly.push(a);
      } catch {
        /* 并发重复写入忽略 */
      }
    }
  }
  return newly;
}

export const achievementRouter = createRouter({
  /** 成就墙：全量列表（含进度与解锁态）；查询时顺带结算一次 */
  list: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    await checkAndUnlock(ctx.user.id);
    const [stats, rows] = await Promise.all([
      computeStats(ctx.user.id),
      db
        .select()
        .from(userAchievements)
        .where(eq(userAchievements.userId, ctx.user.id)),
    ]);
    const unlockedMap = new Map(rows.map((r) => [r.achievementId, r.unlockedAt]));
    return ACHIEVEMENTS.map((a) => ({
      ...a,
      unlocked: unlockedMap.has(a.id),
      unlockedAt: unlockedMap.get(a.id) ?? null,
      progress: Math.min(Math.floor(progressOf(a, stats) * 10) / 10, a.goal),
    }));
  }),

  /** 已解锁成就 id 集合（轻量：皮肤/头像框/贴纸等奖励判定用） */
  unlockedIds: authedQuery.query(async ({ ctx }) => {
    await checkAndUnlock(ctx.user.id);
    const rows = await getDb()
      .select({ achievementId: userAchievements.achievementId })
      .from(userAchievements)
      .where(eq(userAchievements.userId, ctx.user.id));
    return rows.map((r) => r.achievementId);
  }),
});
