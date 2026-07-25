import { z } from "zod";
import { and, eq } from "drizzle-orm";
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
});
