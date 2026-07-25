import { z } from "zod";
import { and, desc, eq, inArray } from "drizzle-orm";
import { photos } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { checkAndUnlock } from "./achievement-router";
import { settleBeijingEvent } from "./event-router";
import { getDb } from "./queries/connection";

export const photosRouter = createRouter({
  /** 我的照片列表（按拍摄时间倒序） */
  list: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(photos)
      .where(eq(photos.userId, ctx.user.id))
      .orderBy(desc(photos.takenAt));
    return rows;
  }),

  /** 收藏一张新捕捉的颜色照片 */
  create: authedQuery
    .input(
      z.object({
        colorId: z.string().max(16),
        colorName: z.string().max(32),
        colorHex: z.string().max(16),
        title: z.string().max(128),
        location: z.string().max(128).default(""),
        seed: z.number().int().default(0),
        /** 实拍照片的压缩 JPEG data URL（可为空） */
        image: z.string().max(4_000_000).optional(),
        lat: z.number().min(-90).max(90).optional(),
        lng: z.number().min(-180).max(180).optional(),
        /** 是否「天空的颜色」（隐藏成就） */
        isSky: z.boolean().optional(),
        /** 颜色来源标签（可选）：sky|plant|food|building|object|other */
        sourceTag: z.string().max(16).optional(),
        /** 「北京行」主题物标记（可选），如 tanghulu */
        beijingObject: z.string().max(24).optional(),
        takenAt: z.date().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const result = await db.insert(photos).values({
        userId: ctx.user.id,
        colorId: input.colorId,
        colorName: input.colorName,
        colorHex: input.colorHex,
        title: input.title,
        location: input.location,
        seed: input.seed,
        image: input.image ?? null,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        isSky: input.isSky ? 1 : 0,
        sourceTag: input.sourceTag ?? null,
        beijingObject: input.beijingObject ?? null,
        takenAt: input.takenAt ?? new Date(),
      });
      const id = Number(result[0].insertId);
      const [row] = await db.select().from(photos).where(eq(photos.id, id));
      /* 成就结算：返回本次新解锁（前端庆祝弹窗） */
      const newAchievements = await checkAndUnlock(ctx.user.id);
      /* 「北京行」活动结算：主题色/主题物/徽章 */
      const beijing = await settleBeijingEvent(ctx.user.id, {
        colorHex: input.colorHex,
        takenAt: row.takenAt,
        lat: input.lat,
        lng: input.lng,
        beijingObject: input.beijingObject,
      });
      return { ...row, newAchievements, beijing };
    }),

  /** 删除一张照片（仅限本人） */
  remove: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .delete(photos)
        .where(and(eq(photos.id, input.id), eq(photos.userId, ctx.user.id)));
      return { ok: true };
    }),

  /** 批量删除（仅限本人） */
  removeMany: authedQuery
    .input(z.object({ ids: z.array(z.number()).min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .delete(photos)
        .where(and(inArray(photos.id, input.ids), eq(photos.userId, ctx.user.id)));
      return { ok: true, count: input.ids.length };
    }),
});
