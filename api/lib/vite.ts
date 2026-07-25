import type { Hono } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import fs from "fs";
import path from "path";

type App = Hono<{ Bindings: HttpBindings }>;

/**
 * 可长缓存的静态资源：
 * - /assets/* 是 Vite 构建产物（文件名带 hash，内容永远不变）
 * - /animals/* 是小动物插画（不会变）
 * - 图标 / manifest / 图片字体等
 * 这些资源浏览器可以强缓存一年（immutable），避免每次进入都重新加载。
 * index.html / boot.js 不在此列，需要每次拉最新。
 */
function isLongCacheAsset(pathname: string): boolean {
  if (pathname.startsWith("/assets/")) return true;
  if (pathname.startsWith("/animals/")) return true;
  if (pathname === "/logo.png" || pathname === "/logo-192.png") return true;
  if (pathname === "/manifest.webmanifest") return true;
  if (/\.(png|jpg|jpeg|gif|svg|webp|ico|woff2?|ttf|eot)$/i.test(pathname)) return true;
  return false;
}

export function serveStaticFiles(app: App) {
  const distPath = path.resolve(import.meta.dirname, "../dist/public");

  // 给静态资源加一年强缓存头（仅在响应成功时）
  app.use("*", async (c, next) => {
    await next();
    if (c.res.status === 200 && isLongCacheAsset(new URL(c.req.url).pathname)) {
      c.header("Cache-Control", "public, max-age=31536000, immutable");
    }
  });

  app.use("*", serveStatic({ root: "./dist/public" }));

  app.notFound((c) => {
    const accept = c.req.header("accept") ?? "";
    if (!accept.includes("text/html")) {
      return c.json({ error: "Not Found" }, 404);
    }
    const indexPath = path.resolve(distPath, "index.html");
    const content = fs.readFileSync(indexPath, "utf-8");
    return c.html(content);
  });
}
