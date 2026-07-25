import { z } from "zod";
import { and, desc, eq, inArray, isNull, gt } from "drizzle-orm";
import { photos } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { checkAndUnlock } from "./achievement-router";
import { settleBeijingEvent } from "./event-router";
import { getDb } from "./queries/connection";

/** 回收站保留期：7 天内可恢复（毫秒） */
const TRASH_RETAIN_MS = 7 * 24 * 60 * 60 * 1000;

export const photosRouter = createRouter({
  /** 我的照片列表（按拍摄时间倒序，仅未删除） */
  list: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(photos)
      .where(and(eq(photos.userId, ctx.user.id), isNull(photos.deletedAt)))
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

  /**
   * 删除一张照片（软删除：仅打 deletedAt 标记，进回收站，7 天内可恢复）。
   * 已在回收站的不会再重复标记。仅限本人。
   */
  remove: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(photos)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(photos.id, input.id),
            eq(photos.userId, ctx.user.id),
            isNull(photos.deletedAt),
          ),
        );
      return { ok: true };
    }),

  /** 批量软删除（仅限本人，只标记未删除的） */
  removeMany: authedQuery
    .input(z.object({ ids: z.array(z.number()).min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(photos)
        .set({ deletedAt: new Date() })
        .where(
          and(
            inArray(photos.id, input.ids),
            eq(photos.userId, ctx.user.id),
            isNull(photos.deletedAt),
          ),
        );
      return { ok: true, count: input.ids.length };
    }),

  /**
   * 回收站列表：deletedAt 非空 + purgedAt 空 + 7 天内（用户可见可恢复）。
   * 按删除时间倒序。超过 7 天或已清空的这里不返回（用户端不可见、不可恢复）。
   */
  trash: authedQuery.query(async ({ ctx }) => {
    const since = new Date(Date.now() - TRASH_RETAIN_MS);
    const rows = await getDb()
      .select()
      .from(photos)
      .where(
        and(
          eq(photos.userId, ctx.user.id),
          isNull(photos.purgedAt),
          gt(photos.deletedAt, since),
        ),
      )
      .orderBy(desc(photos.deletedAt));
    return rows;
  }),

  /** 恢复一张照片（仅回收站 7 天内可恢复，清空过的不可恢复） */
  restore: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const since = new Date(Date.now() - TRASH_RETAIN_MS);
      const db = getDb();
      const [row] = await db
        .select()
        .from(photos)
        .where(
          and(
            eq(photos.id, input.id),
            eq(photos.userId, ctx.user.id),
            isNull(photos.purgedAt),
            gt(photos.deletedAt, since),
          ),
        )
        .limit(1);
      if (!row) return { ok: false as const };
      await db
        .update(photos)
        .set({ deletedAt: null, purgedAt: null })
        .where(eq(photos.id, row.id));
      return { ok: true as const };
    }),

  /** 批量恢复 */
  restoreMany: authedQuery
    .input(z.object({ ids: z.array(z.number()).min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const since = new Date(Date.now() - TRASH_RETAIN_MS);
      await getDb()
        .update(photos)
        .set({ deletedAt: null, purgedAt: null })
        .where(
          and(
            inArray(photos.id, input.ids),
            eq(photos.userId, ctx.user.id),
            isNull(photos.purgedAt),
            gt(photos.deletedAt, since),
          ),
        );
      return { ok: true, count: input.ids.length };
    }),

  /**
   * 清空回收站：把当前回收站内（7 天内、未清空）的照片打 purgedAt 标记。
   * 用户端立即不可见、不可恢复，但数据保留备案（永不物理删除）。
   */
  emptyTrash: authedQuery.mutation(async ({ ctx }) => {
    const since = new Date(Date.now() - TRASH_RETAIN_MS);
    const db = getDb();
    // 先查出要清空的 id（用于返回数量）
    const rows = await db
      .select({ id: photos.id })
      .from(photos)
      .where(
        and(
          eq(photos.userId, ctx.user.id),
          isNull(photos.purgedAt),
          gt(photos.deletedAt, since),
        ),
      );
    if (rows.length > 0) {
      await db
        .update(photos)
        .set({ purgedAt: new Date() })
        .where(
          and(
            inArray(
              photos.id,
              rows.map((r) => r.id),
            ),
            eq(photos.userId, ctx.user.id),
            isNull(photos.purgedAt),
          ),
        );
    }
    return { ok: true, count: rows.length };
  }),
});
