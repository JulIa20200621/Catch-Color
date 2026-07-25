import { z } from "zod";
import { and, desc, eq, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { colorBalls, comments, likes, posts } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { checkAndUnlock } from "./achievement-router";
import { getDb } from "./queries/connection";

export const communityRouter = createRouter({
  /** 社区信息流：全部真实用户的帖子（含点赞数、评论数、我是否赞过） */
  feed: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const rows = await db.select().from(posts).orderBy(desc(posts.id));
    if (rows.length === 0) return [];

    const ids = rows.map((p) => p.id);
    const [likeRows, commentRows] = await Promise.all([
      db.select().from(likes).where(inArray(likes.postId, ids)),
      db
        .select({ postId: comments.postId })
        .from(comments)
        .where(inArray(comments.postId, ids)),
    ]);

    return rows.map((p) => ({
      ...p,
      likeCount:
        p.baseLikes + likeRows.filter((l) => l.postId === p.id).length,
      likedByMe: likeRows.some(
        (l) => l.postId === p.id && l.userId === ctx.user.id,
      ),
      commentCount: commentRows.filter((c) => c.postId === p.id).length,
    }));
  }),

  /** 发布帖子（可附带彩团卡：传 ballId 由服务端快照彩团） */
  create: authedQuery
    .input(
      z.object({
        colorId: z.string().max(16),
        text: z.string().max(500).default(""),
        seed: z.number().int().default(0),
        image: z.string().max(4_000_000).optional(),
        /** 彩团卡帖子：我的彩团 id */
        ballId: z.number().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();

      /* 彩团卡：快照彩团数据，文案默认用彩团名 */
      let ballData: string | null = null;
      let colorId = input.colorId;
      let text = input.text.trim();
      if (input.ballId !== undefined) {
        const [ball] = await db
          .select()
          .from(colorBalls)
          .where(and(eq(colorBalls.id, input.ballId), eq(colorBalls.userId, ctx.user.id)))
          .limit(1);
        if (!ball) throw new TRPCError({ code: "NOT_FOUND", message: "彩团不存在" });
        ballData = JSON.stringify({
          name: ball.name,
          colors: JSON.parse(ball.colors),
          dominant: ball.dominant,
          lucky: ball.lucky === 1,
          day: ball.day,
        });
        colorId = ball.dominant;
        if (!text) text = `我凝的彩团「${ball.name}」`;
      }
      if (!text) throw new TRPCError({ code: "BAD_REQUEST", message: "写点什么再发布吧" });

      const result = await db
        .insert(posts)
        .values({
          userId: ctx.user.id,
          authorName: ctx.user.name?.trim() || "色彩捕捉者",
          authorAvatar: null,
          colorId,
          text,
          seed: input.seed,
          image: input.image ?? null,
          ballData,
        });
      return { id: Number(result[0].insertId) };
    }),

  /** 点赞 / 取消点赞 */
  toggleLike: authedQuery
    .input(z.object({ postId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [existing] = await db
        .select()
        .from(likes)
        .where(
          and(eq(likes.postId, input.postId), eq(likes.userId, ctx.user.id)),
        );
      if (existing) {
        await db.delete(likes).where(eq(likes.id, existing.id));
        return { liked: false };
      }
      await db.insert(likes).values({ postId: input.postId, userId: ctx.user.id });
      /* 帖子作者结算「社区之星」等 */
      const [post] = await db.select({ userId: posts.userId }).from(posts).where(eq(posts.id, input.postId));
      if (post) await checkAndUnlock(post.userId);
      return { liked: true };
    }),

  /** 某帖的评论列表 */
  comments: authedQuery
    .input(z.object({ postId: z.number() }))
    .query(async ({ input }) => {
      return getDb()
        .select()
        .from(comments)
        .where(eq(comments.postId, input.postId))
        .orderBy(comments.id);
    }),

  /** 发表评论 */
  addComment: authedQuery
    .input(z.object({ postId: z.number(), text: z.string().min(1).max(300) }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const result = await db.insert(comments).values({
        postId: input.postId,
        userId: ctx.user.id,
        authorName: ctx.user.name?.trim() || "色彩捕捉者",
        authorAvatar: null,
        text: input.text,
      });
      const [row] = await db
        .select()
        .from(comments)
        .where(eq(comments.id, Number(result[0].insertId)));
      return row;
    }),
});
