import { z } from "zod";
import { and, eq, isNull, or } from "drizzle-orm";
import { battles, friendRequests, friendships, photos, users } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { checkAndUnlock } from "./achievement-router";
import { getDb } from "./queries/connection";
import { statsOf, computeStatsFromRows } from "./queries/stats";

/** 确保用户有好友 ID（6 位数字，唯一），没有则现场分配 */
async function ensureFriendCode(userId: number): Promise<string> {
  const db = getDb();
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (u?.friendCode) return u.friendCode;
  for (let tries = 0; tries < 20; tries++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const dup = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.friendCode, code))
      .limit(1);
    if (dup.length > 0) continue;
    await db.update(users).set({ friendCode: code }).where(eq(users.id, userId));
    return code;
  }
  // 极端情况：兜底用毫秒尾数
  const code = String(Date.now() % 1000000).padStart(6, "0");
  await db.update(users).set({ friendCode: code }).where(eq(users.id, userId));
  return code;
}

async function toPartner(u: typeof users.$inferSelect) {
  const stats = await statsOf(u.id);
  return {
    id: u.id,
    name: u.name?.trim() || "色彩捕捉者",
    avatar: u.avatar,
    friendCode: u.friendCode,
    isDemo: false,
    ...stats,
  };
}

export const friendsRouter = createRouter({
  /** 好友总览：我的统计 + 好友列表 + 其他真实用户（候选人） */
  overview: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const friendCode = await ensureFriendCode(ctx.user.id);

    const myStats = await statsOf(ctx.user.id);
    const me = {
      id: ctx.user.id,
      name: ctx.user.name?.trim() || "色彩捕捉者",
      avatar: ctx.user.avatar,
      friendCode,
      ...myStats,
    };

    const rels = await db
      .select()
      .from(friendships)
      .where(eq(friendships.userId, ctx.user.id));
    const friendIds = new Set(rels.map((r) => r.friendId));

    // 已有待处理申请的用户不再出现在候选里
    const pending = await db
      .select()
      .from(friendRequests)
      .where(
        and(
          or(
            eq(friendRequests.fromUserId, ctx.user.id),
            eq(friendRequests.toUserId, ctx.user.id),
          ),
          eq(friendRequests.status, "pending"),
        ),
      );
    const pendingIds = new Set(
      pending.map((r) =>
        r.fromUserId === ctx.user.id ? r.toUserId : r.fromUserId,
      ),
    );

    const allUsers = await db.select().from(users);
    const friends = [];
    const candidates = [];
    for (const u of allUsers) {
      if (u.id === ctx.user.id) continue;
      if (friendIds.has(u.id)) {
        friends.push(await toPartner(u));
      } else if (!pendingIds.has(u.id) && u.showInWalkers) {
        candidates.push(await toPartner(u));
      }
    }
    return { me, friends, candidates };
  }),

  /** 我的好友申请：收到的（待我验证）+ 我发出的（等待对方） */
  requests: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(friendRequests)
      .where(
        and(
          or(
            eq(friendRequests.fromUserId, ctx.user.id),
            eq(friendRequests.toUserId, ctx.user.id),
          ),
          eq(friendRequests.status, "pending"),
        ),
      );
    const incoming = [];
    const outgoing = [];
    for (const r of rows) {
      const otherId = r.fromUserId === ctx.user.id ? r.toUserId : r.fromUserId;
      const [u] = await db.select().from(users).where(eq(users.id, otherId));
      if (!u) continue;
      const item = { requestId: r.id, ...(await toPartner(u)) };
      if (r.fromUserId === ctx.user.id) outgoing.push(item);
      else incoming.push(item);
    }
    return { incoming, outgoing };
  }),

  /** 发送好友申请（需对方验证通过） */
  sendRequest: authedQuery
    .input(z.object({ friendId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      if (input.friendId === ctx.user.id) return { ok: true, status: "self" as const };
      const db = getDb();
      // 已是好友？
      const [rel] = await db
        .select({ id: friendships.id })
        .from(friendships)
        .where(
          and(
            eq(friendships.userId, ctx.user.id),
            eq(friendships.friendId, input.friendId),
          ),
        )
        .limit(1);
      if (rel) return { ok: true, status: "already" as const };
      // 对方已经向我发过申请？直接互认通过
      const [reverse] = await db
        .select()
        .from(friendRequests)
        .where(
          and(
            eq(friendRequests.fromUserId, input.friendId),
            eq(friendRequests.toUserId, ctx.user.id),
            eq(friendRequests.status, "pending"),
          ),
        )
        .limit(1);
      if (reverse) {
        await db
          .update(friendRequests)
          .set({ status: "accepted" })
          .where(eq(friendRequests.id, reverse.id));
        await db.insert(friendships).values([
          { userId: ctx.user.id, friendId: input.friendId },
          { userId: input.friendId, friendId: ctx.user.id },
        ]);
        return { ok: true, status: "accepted" as const };
      }
      await db
        .insert(friendRequests)
        .values({ fromUserId: ctx.user.id, toUserId: input.friendId })
        .onDuplicateKeyUpdate({ set: { status: "pending" } });
      return { ok: true, status: "pending" as const };
    }),

  /** 通过好友申请（双方互加） */
  accept: authedQuery
    .input(z.object({ requestId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [req] = await db
        .select()
        .from(friendRequests)
        .where(
          and(
            eq(friendRequests.id, input.requestId),
            eq(friendRequests.toUserId, ctx.user.id),
            eq(friendRequests.status, "pending"),
          ),
        )
        .limit(1);
      if (!req) return { ok: false };
      await db
        .update(friendRequests)
        .set({ status: "accepted" })
        .where(eq(friendRequests.id, req.id));
      await db
        .insert(friendships)
        .values([
          { userId: ctx.user.id, friendId: req.fromUserId },
          { userId: req.fromUserId, friendId: ctx.user.id },
        ])
        .onDuplicateKeyUpdate({ set: { friendId: req.fromUserId } });
      /* 双方都结算一次（社交达人等） */
      const [newAchievements] = await Promise.all([
        checkAndUnlock(ctx.user.id),
        checkAndUnlock(req.fromUserId),
      ]);
      return { ok: true, newAchievements };
    }),

  /** 拒绝好友申请 */
  reject: authedQuery
    .input(z.object({ requestId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(friendRequests)
        .set({ status: "rejected" })
        .where(
          and(
            eq(friendRequests.id, input.requestId),
            eq(friendRequests.toUserId, ctx.user.id),
          ),
        );
      return { ok: true };
    }),

  /** 按好友 ID 搜索用户 */
  search: authedQuery
    .input(z.object({ code: z.string().trim().min(4).max(8) }))
    .query(async ({ ctx, input }) => {
      const [u] = await getDb()
        .select()
        .from(users)
        .where(eq(users.friendCode, input.code));
      if (!u || u.id === ctx.user.id) return null;
      return toPartner(u);
    }),

  /** 发起 PK：真实数据计分并记录战绩 */
  pk: authedQuery
    .input(
      z.object({
        friendId: z.number(),
        type: z.enum(["photos", "colors"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [mine, theirs] = await Promise.all([
        statsOf(ctx.user.id),
        statsOf(input.friendId),
      ]);
      const myScore = input.type === "photos" ? mine.total : mine.colorKinds;
      const friendScore =
        input.type === "photos" ? theirs.total : theirs.colorKinds;
      await getDb().insert(battles).values({
        userId: ctx.user.id,
        friendId: input.friendId,
        type: input.type,
        myScore,
        friendScore,
      });
      return { myScore, friendScore };
    }),

  /**
   * 全服排行榜：高效实现——仅 2 条 SQL（全部用户 + 全部未删除照片），
   * 内存分组计算统计，按今日颜色数降序、累计色种类次序排序。
   * 返回 Top20 + 我的排名 + 我的统计。
   */
  globalRanking: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const [allUsers, allPhotos] = await Promise.all([
      db.select().from(users),
      db
        .select({
          userId: photos.userId,
          colorId: photos.colorId,
          takenAt: photos.takenAt,
        })
        .from(photos)
        .where(isNull(photos.deletedAt)),
    ]);

    /* 按 userId 分组照片 */
    const photosByUser = new Map<number, { colorId: string; takenAt: Date }[]>();
    for (const p of allPhotos) {
      let arr = photosByUser.get(p.userId);
      if (!arr) {
        arr = [];
        photosByUser.set(p.userId, arr);
      }
      arr.push({ colorId: p.colorId, takenAt: p.takenAt });
    }

    const ranked = allUsers
      .map((u) => {
        const rows = photosByUser.get(u.id) ?? [];
        const stats = computeStatsFromRows(rows);
        return {
          id: u.id,
          name: u.name?.trim() || "色彩捕捉者",
          avatar: u.avatar,
          ...stats,
        };
      })
      .sort(
        (a, b) =>
          b.todayColors - a.todayColors || b.colorKinds - a.colorKinds,
      );

    const myIndex = ranked.findIndex((r) => r.id === ctx.user.id);
    return {
      top: ranked.slice(0, 20),
      myRank: myIndex >= 0 ? myIndex + 1 : null,
      totalUsers: ranked.length,
      me:
        myIndex >= 0
          ? ranked[myIndex]
          : null,
    };
  }),
});
