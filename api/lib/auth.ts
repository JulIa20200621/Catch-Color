import * as cookie from "cookie";
import type { User } from "@db/schema";
import { Session } from "@contracts/constants";
import { Errors } from "@contracts/errors";
import { signSessionToken, verifySessionToken } from "./session";
import { findUserById } from "../queries/users";

/** 从请求头解析 cookie → 验证 JWT → 查用户。被 tRPC context 调用 */
export async function authenticateRequest(
  headers: Headers,
): Promise<User> {
  const cookies = cookie.parse(headers.get("cookie") || "");
  const token = cookies[Session.cookieName];
  if (!token) {
    throw Errors.forbidden("Invalid authentication token.");
  }
  const claim = await verifySessionToken(token);
  if (!claim) {
    throw Errors.forbidden("Invalid authentication token.");
  }
  const user = await findUserById(claim.userId);
  if (!user) {
    throw Errors.forbidden("User not found. Please re-login.");
  }
  return user;
}

/** 为指定 userId 签发 session token */
export async function createSessionToken(userId: number): Promise<string> {
  return signSessionToken({ userId });
}
