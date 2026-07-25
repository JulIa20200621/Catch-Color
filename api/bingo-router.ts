import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { bingos } from "@db/schema";
import { BINGO_TARGET_LIKES } from "@contracts/demo-data";
import { authedQuery, createRouter } from "./middleware";
import { checkAndUnlock } from "./achievement-router";
import { getDb } from "./queries/connection";

const cellSchema = z.object({
  colorId: z.string().max(16),
  photoId: z.number().nullable(),
  note: z.string().max(100),
});

export type BingoCell = z.infer<typeof cellSchema>;

function parseCells(json: string): BingoCell[] {
  try {
    return JSON.parse(json) as BingoCell[];
  } catch {
    return [];
  }
}

export const bingoRouter = createRouter({
  /** 我最新的九宫格（没有则返回 null） */
  current: authedQuery.query(async ({ ctx }) => {
    const [row] = await getDb()
      .select()
      .from(bingos)
      .where(eq(bingos.userId, ctx.user.id))
      .orderBy(desc(bingos.id))
      .limit(1);
    if (!row) return null;
    return { ...row, cells: parseCells(row.cells) };
  }),

  /** 保存草稿（没有则创建；已发布的不允许再改） */
  save: authedQuery
    .input(z.object({ cells: z.array(cellSchema).length(9) }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [row] = await db
        .select()
        .from(bingos)
        .where(eq(bingos.userId, ctx.user.id))
        .orderBy(desc(bingos.id))
        .limit(1);
      const json = JSON.stringify(input.cells);
      if (!row) {
        const result = await db.insert(bingos).values({
          userId: ctx.user.id,
          cells: json,
        });
        return { id: Number(result[0].insertId) };
      }
      if (row.status === "published") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "已发布的九宫格不能再修改" });
      }
      await db.update(bingos).set({ cells: json }).where(eq(bingos.id, row.id));
      return { id: row.id };
    }),

  /** 发布九宫格（需要 9 格全部填满） */
  publish: authedQuery.mutation(async ({ ctx }) => {
    const db = getDb();
    const [row] = await db
      .select()
      .from(bingos)
      .where(eq(bingos.userId, ctx.user.id))
      .orderBy(desc(bingos.id))
      .limit(1);
    if (!row) throw new TRPCError({ code: "BAD_REQUEST", message: "还没有九宫格草稿" });
    if (row.status === "published") return { id: row.id };
    const cells = parseCells(row.cells);
    if (cells.length !== 9 || cells.some((c) => c.photoId === null)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "9 格全部填满才能发布哦" });
    }
    await db.update(bingos).set({ status: "published" }).where(eq(bingos.id, row.id));
    /* 话题引领者等成就结算 */
    const newAchievements = await checkAndUnlock(ctx.user.id);
    return { id: row.id, newAchievements };
  }),

  /** 集赞（原型：模拟好友点赞，增加 likes） */
  addLikes: authedQuery
    .input(z.object({ count: z.number().int().min(1).max(20) }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [row] = await db
        .select()
        .from(bingos)
        .where(eq(bingos.userId, ctx.user.id))
        .orderBy(desc(bingos.id))
        .limit(1);
      if (!row || row.status !== "published") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "先发布九宫格才能集赞" });
      }
      const next = row.likes + input.count;
      await db.update(bingos).set({ likes: next }).where(eq(bingos.id, row.id));
      return { likes: next };
    }),

  /** 达标兑奖 */
  claimReward: authedQuery.mutation(async ({ ctx }) => {
    const db = getDb();
    const [row] = await db
      .select()
      .from(bingos)
      .where(eq(bingos.userId, ctx.user.id))
      .orderBy(desc(bingos.id))
      .limit(1);
    if (!row || row.status !== "published") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "先发布九宫格" });
    }
    if (row.likes < BINGO_TARGET_LIKES) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `集满 ${BINGO_TARGET_LIKES} 个赞才能兑奖` });
    }
    if (row.rewardClaimed) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "奖励已经领过啦" });
    }
    await db.update(bingos).set({ rewardClaimed: 1 }).where(eq(bingos.id, row.id));
    return { ok: true };
  }),
});
