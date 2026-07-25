import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { diaries } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { getDb } from "./queries/connection";

export const diariesRouter = createRouter({
  /** 获取某一天的手帐（没有则返回 null） */
  getByDate: authedQuery
    .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .query(async ({ ctx, input }) => {
      const [row] = await getDb()
        .select()
        .from(diaries)
        .where(
          and(eq(diaries.userId, ctx.user.id), eq(diaries.date, input.date)),
        );
      return row ?? null;
    }),

  /** 我写过手帐的所有日期（用于日历上的 📖 标记） */
  listDates: authedQuery.query(async ({ ctx }) => {
    const rows = await getDb()
      .select({ date: diaries.date })
      .from(diaries)
      .where(eq(diaries.userId, ctx.user.id));
    return rows.map((r) => r.date);
  }),

  /**
   * 我的所有手帐（按日期倒序），用于「我的」页心情历史。
   * 返回 date / mood / text，text 截断到 80 字以内做预览（前端如需全文用 getByDate）。
   */
  listAll: authedQuery.query(async ({ ctx }) => {
    const rows = await getDb()
      .select({
        id: diaries.id,
        date: diaries.date,
        mood: diaries.mood,
        text: diaries.text,
      })
      .from(diaries)
      .where(eq(diaries.userId, ctx.user.id))
      .orderBy(desc(diaries.date));
    return rows.map((r) => ({
      id: r.id,
      date: r.date,
      mood: r.mood,
      text: (r.text ?? "").slice(0, 80),
    }));
  }),

  /** 保存/更新某一天的手帐（一人一天一篇） */
  upsert: authedQuery
    .input(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        mood: z.number().int().min(0).max(4),
        text: z.string().max(2000).default(""),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [existing] = await db
        .select()
        .from(diaries)
        .where(
          and(eq(diaries.userId, ctx.user.id), eq(diaries.date, input.date)),
        );
      if (existing) {
        await db
          .update(diaries)
          .set({ mood: input.mood, text: input.text })
          .where(eq(diaries.id, existing.id));
        const [row] = await db
          .select()
          .from(diaries)
          .where(eq(diaries.id, existing.id));
        return row;
      }
      const result = await db.insert(diaries).values({
        userId: ctx.user.id,
        date: input.date,
        mood: input.mood,
        text: input.text,
      });
      const id = Number(result[0].insertId);
      const [row] = await db.select().from(diaries).where(eq(diaries.id, id));
      return row;
    }),

  /**
   * 仅更新某天的心情档位（保留已有文字）。
   * 用于「我的」页心情打卡：没有手帐则新建一篇只含心情的记录。
   */
  setMood: authedQuery
    .input(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        mood: z.number().int().min(0).max(4),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [existing] = await db
        .select()
        .from(diaries)
        .where(
          and(eq(diaries.userId, ctx.user.id), eq(diaries.date, input.date)),
        );
      if (existing) {
        await db
          .update(diaries)
          .set({ mood: input.mood })
          .where(eq(diaries.id, existing.id));
        const [row] = await db
          .select()
          .from(diaries)
          .where(eq(diaries.id, existing.id));
        return row;
      }
      const result = await db.insert(diaries).values({
        userId: ctx.user.id,
        date: input.date,
        mood: input.mood,
        text: "",
      });
      const id = Number(result[0].insertId);
      const [row] = await db.select().from(diaries).where(eq(diaries.id, id));
      return row;
    }),
});
