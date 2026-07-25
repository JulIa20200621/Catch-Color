import { z } from "zod";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import { friendships, photos, pkBattles, trackPoints, users } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { checkAndUnlock } from "./achievement-router";
import { getDb } from "./queries/connection";

/** 用户基础信息（对战双方展示用） */
async function sideInfo(userId: number) {
  const [u] = await getDb().select().from(users).where(eq(users.id, userId));
  return { id: userId, name: u?.name ?? "伙伴", avatar: u?.avatar ?? null };
}

/** PK 开始后（可选截止）某方的实时数据：照片、颜色数、轨迹 */
async function sideData(userId: number, since: Date, until?: Date) {
  const db = getDb();
  const photoCond = until
    ? and(eq(photos.userId, userId), isNull(photos.deletedAt), gte(photos.takenAt, since), lte(photos.takenAt, until))
    : and(eq(photos.userId, userId), isNull(photos.deletedAt), gte(photos.takenAt, since));
  const trackCond = until
    ? and(eq(trackPoints.userId, userId), gte(trackPoints.takenAt, since), lte(trackPoints.takenAt, until))
    : and(eq(trackPoints.userId, userId), gte(trackPoints.takenAt, since));
  const [ph, tr] = await Promise.all([
    db
      .select({
        id: photos.id,
        colorId: photos.colorId,
        lat: photos.lat,
        lng: photos.lng,
      })
      .from(photos)
      .where(photoCond)
      .orderBy(asc(photos.takenAt)),
    db
      .select({ lat: trackPoints.lat, lng: trackPoints.lng })
      .from(trackPoints)
      .where(trackCond)
      .orderBy(asc(trackPoints.takenAt)),
  ]);
  // 轨迹点过多时均匀抽样（最多 600 点）
  const step = Math.max(1, Math.ceil(tr.length / 600));
  const track = tr.filter((_, i) => i % step === 0);
  return {
    photoCount: ph.length,
    colorCount: new Set(ph.map((p) => p.colorId)).size,
    geoPhotos: ph.filter((p) => p.lat != null && p.lng != null),
    track,
  };
}

export const battleRouter = createRouter({
  /** 发起挑战（创建 pending；已有进行中的挑战则返回现有） */
  invite: authedQuery
    .input(z.object({ friendId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const myId = ctx.user.id;
      if (input.friendId === myId) throw new Error("不能和自己 PK");
      const fr = await db
        .select({ id: friendships.id })
        .from(friendships)
        .where(
          and(eq(friendships.userId, myId), eq(friendships.friendId, input.friendId)),
        )
        .limit(1);
      if (fr.length === 0) throw new Error("还不是好友，先加好友吧");
      const existing = await db
        .select()
        .from(pkBattles)
        .where(
          and(
            or(
              and(eq(pkBattles.userA, myId), eq(pkBattles.userB, input.friendId)),
              and(eq(pkBattles.userA, input.friendId), eq(pkBattles.userB, myId)),
            ),
            inArray(pkBattles.status, ["pending", "active"]),
          ),
        )
        .limit(1);
      if (existing.length > 0) {
        const b = existing[0];
        return {
          outcome: "existing" as const,
          battleId: b.id,
          battleStatus: b.status,
          invitedByMe: b.userA === myId,
        };
      }
      const [ret] = await db
        .insert(pkBattles)
        .values({ userA: myId, userB: input.friendId });
      return { outcome: "invited" as const, battleId: Number(ret.insertId) };
    }),

  /** 应战 / 婉拒（仅被挑战方） */
  respond: authedQuery
    .input(z.object({ battleId: z.number(), accept: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [b] = await db.select().from(pkBattles).where(eq(pkBattles.id, input.battleId));
      if (!b || b.userB !== ctx.user.id) throw new Error("没有这场挑战");
      if (b.status !== "pending") throw new Error("挑战已失效");
      if (input.accept) {
        // 接受的那一刻双方同时开跑
        await db
          .update(pkBattles)
          .set({ status: "active", startedAt: new Date() })
          .where(eq(pkBattles.id, b.id));
        return { outcome: "active" as const, battleId: b.id };
      }
      await db.update(pkBattles).set({ status: "declined" }).where(eq(pkBattles.id, b.id));
      return { outcome: "declined" as const };
    }),

  /** 撤回尚未被接受的挑战（仅发起方） */
  cancel: authedQuery
    .input(z.object({ battleId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [b] = await db.select().from(pkBattles).where(eq(pkBattles.id, input.battleId));
      if (!b || b.userA !== ctx.user.id || b.status !== "pending") throw new Error("无法撤回");
      await db.delete(pkBattles).where(eq(pkBattles.id, input.battleId));
      return { ok: true };
    }),

  /** 轮询：我相关的 pending / active 挑战（双方靠它同步进入战场） */
  current: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const myId = ctx.user.id;
    const rows = await db
      .select()
      .from(pkBattles)
      .where(
        and(
          or(eq(pkBattles.userA, myId), eq(pkBattles.userB, myId)),
          inArray(pkBattles.status, ["pending", "active"]),
        ),
      )
      .orderBy(desc(pkBattles.createdAt))
      .limit(1);
    const b = rows[0];
    if (!b) return null;
    const opponentId = b.userA === myId ? b.userB : b.userA;
    const opponent = await sideInfo(opponentId);
    return {
      battleId: b.id,
      status: b.status,
      role: b.userA === myId ? ("inviter" as const) : ("invitee" as const),
      startedAt: b.startedAt,
      opponent,
    };
  }),

  /** 战场实时状态：双方计数、轨迹与拍摄点（active 实时算；finished 走快照区间） */
  state: authedQuery
    .input(z.object({ battleId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const [b] = await db.select().from(pkBattles).where(eq(pkBattles.id, input.battleId));
      if (!b || (b.userA !== ctx.user.id && b.userB !== ctx.user.id)) {
        throw new Error("没有这场 PK");
      }
      const myId = ctx.user.id;
      const opponentId = b.userA === myId ? b.userB : b.userA;
      const [me, opponent] = await Promise.all([sideInfo(myId), sideInfo(opponentId)]);
      const empty = { photoCount: 0, colorCount: 0, geoPhotos: [], track: [] };
      if ((b.status !== "active" && b.status !== "finished") || !b.startedAt) {
        return {
          status: b.status,
          startedAt: b.startedAt,
          endedAt: b.endedAt,
          durationSec: b.durationSec,
          winnerId: b.winnerId,
          me: { ...me, ...empty },
          opponent: { ...opponent, ...empty },
        };
      }
      const until = b.status === "finished" ? (b.endedAt ?? undefined) : undefined;
      const [myData, opData] = await Promise.all([
        sideData(myId, b.startedAt, until),
        sideData(opponentId, b.startedAt, until),
      ]);
      // finished 时以快照计数为准（防止结束时刻的边界误差）
      const myIsA = b.userA === myId;
      if (b.status === "finished") {
        myData.photoCount = (myIsA ? b.aPhotos : b.bPhotos) ?? myData.photoCount;
        myData.colorCount = (myIsA ? b.aColors : b.bColors) ?? myData.colorCount;
        opData.photoCount = (myIsA ? b.bPhotos : b.aPhotos) ?? opData.photoCount;
        opData.colorCount = (myIsA ? b.bColors : b.aColors) ?? opData.colorCount;
      }
      return {
        status: b.status,
        startedAt: b.startedAt,
        endedAt: b.endedAt,
        durationSec: b.durationSec,
        winnerId: b.winnerId,
        me: { ...me, ...myData },
        opponent: { ...opponent, ...opData },
      };
    }),

  /** 手动结束 PK（任一方）：记录时长、双方张数与颜色数、判定胜负 */
  finish: authedQuery
    .input(z.object({ battleId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [b] = await db.select().from(pkBattles).where(eq(pkBattles.id, input.battleId));
      if (!b || (b.userA !== ctx.user.id && b.userB !== ctx.user.id)) {
        throw new Error("没有这场 PK");
      }
      if (b.status !== "active" || !b.startedAt) throw new Error("PK 未在进行中");
      const endedAt = new Date();
      const [aData, bData] = await Promise.all([
        sideData(b.userA, b.startedAt, endedAt),
        sideData(b.userB, b.startedAt, endedAt),
      ]);
      const durationSec = Math.max(
        1,
        Math.round((endedAt.getTime() - b.startedAt.getTime()) / 1000),
      );
      // 胜负：先比照片张数，平手比颜色种数，再平则平局
      let winnerId: number | null = null;
      if (aData.photoCount !== bData.photoCount) {
        winnerId = aData.photoCount > bData.photoCount ? b.userA : b.userB;
      } else if (aData.colorCount !== bData.colorCount) {
        winnerId = aData.colorCount > bData.colorCount ? b.userA : b.userB;
      }
      await db
        .update(pkBattles)
        .set({
          status: "finished",
          endedAt,
          aPhotos: aData.photoCount,
          bPhotos: bData.photoCount,
          aColors: aData.colorCount,
          bColors: bData.colorCount,
          durationSec,
          winnerId,
        })
        .where(eq(pkBattles.id, b.id));
      /* 双方都做成就结算（初次交锋/常胜将军/最佳拍档/散步天团…） */
      const [newAchievements] = await Promise.all([
        checkAndUnlock(ctx.user.id),
        checkAndUnlock(b.userA === ctx.user.id ? b.userB : b.userA),
      ]);
      return { ok: true, winnerId, durationSec, newAchievements };
    }),
});
