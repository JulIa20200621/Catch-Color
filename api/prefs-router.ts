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

  /** 设置是否展示「也在散步的人」板块（控制自己是否看到该板块） */
  setShowWalkers: authedQuery
    .input(z.object({ show: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(users)
        .set({ showWalkers: input.show })
        .where(eq(users.id, ctx.user.id));
      return { ok: true, show: input.show };
    }),

  /** 设置是否出现在别人的「也在散步的人」候选人列表中（隐私控制） */
  setShowInWalkers: authedQuery
    .input(z.object({ show: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(users)
        .set({ showInWalkers: input.show })
        .where(eq(users.id, ctx.user.id));
      return { ok: true, show: input.show };
    }),

  /** 设置排行榜默认展示类别 */
  setDefaultRanking: authedQuery
    .input(z.object({ type: z.enum(["friends", "global"]) }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(users)
        .set({ defaultRanking: input.type })
        .where(eq(users.id, ctx.user.id));
      return { ok: true, type: input.type };
    }),

  /** 设置个人主页隐私项（控制他人查看我的主页时可见的内容） */
  setProfilePrivacy: authedQuery
    .input(
      z.object({
        field: z.enum([
          "profileShowStats",
          "profileShowPalette",
          "profileShowPhotos",
          "profileShowMood",
        ]),
        show: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(users)
        .set({ [input.field]: input.show })
        .where(eq(users.id, ctx.user.id));
      return { ok: true, field: input.field, show: input.show };
    }),
});
