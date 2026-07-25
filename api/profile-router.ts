import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { diaries, friendRequests, friendships, photos, users } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { getDb } from "./queries/connection";
import { statsOf } from "./queries/stats";

export const profileRouter = createRouter({
  /**
   * 获取某用户的主页数据。
   * - 查看自己：展示全部内容 + 隐私设置开关状态
   * - 查看他人：仅展示对方开启了公开展示的内容
   * 同时返回与对方的好友关系状态（是否好友 / 有无待处理申请）。
   */
  get: authedQuery
    .input(z.object({ userId: z.number() }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const [target] = await db
        .select()
        .from(users)
        .where(eq(users.id, input.userId));
      if (!target) {
        throw new TRPCError({ code: "NOT_FOUND", message: "用户不存在" });
      }

      const isSelf = target.id === ctx.user.id;

      /* 隐私判定：自己看自己全部可见；他人看需尊重对方设置 */
      const showStats = isSelf || target.profileShowStats;
      const showPalette = isSelf || target.profileShowPalette;
      const showPhotos = isSelf || target.profileShowPhotos;
      const showMood = isSelf || target.profileShowMood;

      /* 并行拉取所需数据（仅拉取需要展示的部分，减少无用查询） */
      const [stats, recentPhotos, recentMoods, unlockedColors, friendship, pendingReq] =
        await Promise.all([
          showStats ? statsOf(target.id) : Promise.resolve(null),
          showPhotos
            ? db
                .select({
                  id: photos.id,
                  colorId: photos.colorId,
                  colorHex: photos.colorHex,
                  title: photos.title,
                  image: photos.image,
                  takenAt: photos.takenAt,
                })
                .from(photos)
                .where(
                  and(eq(photos.userId, target.id), isNull(photos.deletedAt)),
                )
                .orderBy(desc(photos.takenAt))
                .limit(9)
            : Promise.resolve(null),
          showMood
            ? db
                .select({ date: diaries.date, mood: diaries.mood })
                .from(diaries)
                .where(eq(diaries.userId, target.id))
                .orderBy(desc(diaries.date))
                .limit(7)
            : Promise.resolve(null),
          showPalette
            ? db
                .selectDistinct({ colorId: photos.colorId })
                .from(photos)
                .where(
                  and(eq(photos.userId, target.id), isNull(photos.deletedAt)),
                )
            : Promise.resolve(null),
          /* 好友关系 */
          db
            .select({ id: friendships.id })
            .from(friendships)
            .where(
              and(
                eq(friendships.userId, ctx.user.id),
                eq(friendships.friendId, target.id),
              ),
            )
            .limit(1),
          /* 待处理申请（双向） */
          db
            .select({
              id: friendRequests.id,
              fromUserId: friendRequests.fromUserId,
              status: friendRequests.status,
            })
            .from(friendRequests)
            .where(
              and(
                or(
                  and(
                    eq(friendRequests.fromUserId, ctx.user.id),
                    eq(friendRequests.toUserId, target.id),
                  ),
                  and(
                    eq(friendRequests.fromUserId, target.id),
                    eq(friendRequests.toUserId, ctx.user.id),
                  ),
                ),
                eq(friendRequests.status, "pending"),
              ),
            )
            .limit(1),
        ]);

      return {
        id: target.id,
        name: target.name?.trim() || "色彩捕捉者",
        avatar: target.avatar,
        friendCode: target.friendCode,
        createdAt: target.createdAt,
        isSelf,
        stats,
        unlockedColors: unlockedColors
          ? unlockedColors.map((r) => r.colorId)
          : null,
        recentPhotos,
        recentMoods,
        /* 好友关系状态 */
        isFriend: friendship.length > 0,
        pendingRequest: pendingReq.length > 0
          ? {
              requestId: pendingReq[0].id,
              direction:
                pendingReq[0].fromUserId === ctx.user.id
                  ? ("outgoing" as const)
                  : ("incoming" as const),
            }
          : null,
        /* 隐私设置（仅自己可见） */
        privacy: isSelf
          ? {
              showStats: target.profileShowStats,
              showPalette: target.profileShowPalette,
              showPhotos: target.profileShowPhotos,
              showMood: target.profileShowMood,
            }
          : null,
      };
    }),
});
