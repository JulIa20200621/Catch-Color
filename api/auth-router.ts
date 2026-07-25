import { z } from "zod";
import * as cookie from "cookie";
import { TRPCError } from "@trpc/server";
import { Session } from "@contracts/constants";
import { getSessionCookieOptions } from "./lib/cookies";
import { createSessionToken } from "./lib/auth";
import { hashPassword, verifyPassword } from "./lib/password";
import { sendVerificationCode } from "./lib/email";
import {
  canSendCode,
  consumeVerificationCode,
  createVerificationCode,
} from "./queries/auth";
import { createUser, findUserByEmail, updateLastSignIn } from "./queries/users";
import { createRouter, authedQuery, publicQuery } from "./middleware";

function setSessionCookie(
  resHeaders: Headers,
  reqHeaders: Headers,
  token: string,
) {
  const opts = getSessionCookieOptions(reqHeaders);
  resHeaders.append(
    "set-cookie",
    cookie.serialize(Session.cookieName, token, {
      httpOnly: opts.httpOnly,
      path: opts.path,
      sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
      secure: opts.secure,
      maxAge: Session.maxAgeMs / 1000,
    }),
  );
}

export const authRouter = createRouter({
  me: authedQuery.query((opts) => opts.ctx.user),

  logout: authedQuery.mutation(async ({ ctx }) => {
    const opts = getSessionCookieOptions(ctx.req.headers);
    ctx.resHeaders.append(
      "set-cookie",
      cookie.serialize(Session.cookieName, "", {
        httpOnly: opts.httpOnly,
        path: opts.path,
        sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
        secure: opts.secure,
        maxAge: 0,
      }),
    );
    return { success: true };
  }),

  sendCode: publicQuery
    .input(z.object({ email: z.string().email() }))
    .mutation(async ({ input }) => {
      const ok = await canSendCode(input.email);
      if (!ok) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "验证码发送过于频繁，请 60 秒后重试",
        });
      }
      const code = await createVerificationCode(input.email);
      try {
        await sendVerificationCode(input.email, code);
      } catch (err) {
        console.error("[auth] 邮件发送失败:", err);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "验证码发送失败，请稍后重试",
        });
      }
      return { success: true };
    }),

  register: publicQuery
    .input(
      z.object({
        email: z.string().email(),
        code: z.string().length(6),
        password: z.string().min(6, "密码至少 6 位"),
        name: z.string().min(1).max(32).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const valid = await consumeVerificationCode(input.email, input.code);
      if (!valid) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "验证码无效或已过期",
        });
      }
      const existing = await findUserByEmail(input.email);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "该邮箱已注册，请直接登录",
        });
      }
      const user = await createUser({
        email: input.email,
        name: input.name,
        passwordHash: hashPassword(input.password),
      });
      if (!user) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "创建用户失败",
        });
      }
      const token = await createSessionToken(user.id);
      setSessionCookie(ctx.resHeaders, ctx.req.headers, token);
      return { success: true, user };
    }),

  login: publicQuery
    .input(
      z.object({
        email: z.string().email(),
        password: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = await findUserByEmail(input.email);
      if (!user || !user.passwordHash) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "邮箱或密码错误",
        });
      }
      if (!verifyPassword(input.password, user.passwordHash)) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "邮箱或密码错误",
        });
      }
      await updateLastSignIn(user.id);
      const token = await createSessionToken(user.id);
      setSessionCookie(ctx.resHeaders, ctx.req.headers, token);
      return { success: true, user };
    }),

  loginWithCode: publicQuery
    .input(
      z.object({
        email: z.string().email(),
        code: z.string().length(6),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const valid = await consumeVerificationCode(input.email, input.code);
      if (!valid) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "验证码无效或已过期",
        });
      }
      const user = await findUserByEmail(input.email);
      if (!user) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "该邮箱未注册，请先注册",
        });
      }
      await updateLastSignIn(user.id);
      const token = await createSessionToken(user.id);
      setSessionCookie(ctx.resHeaders, ctx.req.headers, token);
      return { success: true, user };
    }),
});