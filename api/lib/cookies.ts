import type { CookieOptions } from "hono/utils/cookie";

/** 判断当前请求是否为 HTTPS（直连或经反向代理） */
function isSecure(headers: Headers): boolean {
  // 反向代理（Nginx）转发时带 x-forwarded-proto
  const forwarded = headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.includes("https");
  // 无代理时靠 host 判断 localhost
  const host = headers.get("host") || "";
  return host.startsWith("localhost:") || host.startsWith("127.0.0.1:");
}

export function getSessionCookieOptions(headers: Headers): CookieOptions {
  const https = isSecure(headers);
  // HTTP 连接：secure 必须 false，sameSite 用 Lax（None 要求 secure）
  // HTTPS 连接：secure=true, sameSite=None（允许跨站）
  return {
    httpOnly: true,
    path: "/",
    sameSite: https ? "None" : "Lax",
    secure: https,
  };
}
