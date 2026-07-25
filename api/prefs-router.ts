import { z } from "zod";
import { eq } from "drizzle-orm";
import { users } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { getDb } from "./queries/connection";

export const prefsRouter = createRouter({
  /** 拍摄模式偏好：ask 每次都问 / single 一个颜色拍多张 / multi 收集不同颜色 */
  setShootMode: authedQuery
    .input(z.object({ mode: z.enum(["ask", "single", "multi"]) }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(users)
        .set({ shootMode: input.mode })
        .where(eq(users.id, ctx.user.id));
      return { ok: true, mode: input.mode };
    }),

  /** 修改头像和昵称 */
  updateProfile: authedQuery
    .input(
      z.object({
        name: z.string().trim().min(1).max(16),
        avatar: z.string().max(256),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(users)
        .set({ name: input.name, avatar: input.avatar })
        .where(eq(users.id, ctx.user.id));
      return { ok: true };
    }),
});
