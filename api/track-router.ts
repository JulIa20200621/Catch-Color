import { z } from "zod";
import { and, asc, eq, gte, isNotNull, isNull, lt } from "drizzle-orm";
import { photos, trackPoints } from "@db/schema";
import { authedQuery, createRouter } from "./middleware";
import { getDb } from "./queries/connection";

export const trackRouter = createRouter({
  /** 批量追加 GPS 轨迹点（散步过程中前端定时上报） */
  append: authedQuery
    .input(
      z.object({
        points: z
          .array(
            z.object({
              lat: z.number().min(-90).max(90),
              lng: z.number().min(-180).max(180),
              takenAt: z.date(),
            }),
          )
          .min(1)
          .max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .insert(trackPoints)
        .values(
          input.points.map((p) => ({
            userId: ctx.user.id,
            lat: p.lat,
            lng: p.lng,
            takenAt: p.takenAt,
          })),
        );
      return { ok: true, count: input.points.length };
    }),

  /** 最近 N 天的轨迹，按日期分组（用于合并轨迹视图） */
  recent: authedQuery
    .input(z.object({ days: z.number().int().min(1).max(7).default(3) }))
    .query(async ({ ctx, input }) => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - (input.days - 1));
      const rows = await getDb()
        .select()
        .from(trackPoints)
        .where(
          and(
            eq(trackPoints.userId, ctx.user.id),
            gte(trackPoints.takenAt, start),
          ),
        )
        .orderBy(asc(trackPoints.takenAt));
      const pad = (n: number) => String(n).padStart(2, "0");
      const groups = new Map<string, typeof rows>();
      for (const r of rows) {
        const d = new Date(r.takenAt);
        const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(r);
      }
      return [...groups.entries()].map(([date, points]) => ({ date, points }));
    }),

  /** 查询某一天的轨迹（按时间正序），date 为 YYYY-MM-DD */
  list: authedQuery
    .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .query(async ({ ctx, input }) => {
      const start = new Date(`${input.date}T00:00:00`);
      const end = new Date(start.getTime() + 24 * 3600 * 1000);
      return getDb()
        .select()
        .from(trackPoints)
        .where(
          and(
            eq(trackPoints.userId, ctx.user.id),
            gte(trackPoints.takenAt, start),
            lt(trackPoints.takenAt, end),
          ),
        )
        .orderBy(asc(trackPoints.takenAt));
    }),

  /**
   * 本周颜色之路：全城（所有用户）近 7 天带坐标照片的网格热力。
   * 0.01° 格子（约 1km）聚类，每格取主导色；hotspot = 单格同色张数最多的街区。
   */
  colorRoad: authedQuery.query(async () => {
    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const rows = await getDb()
      .select({
        colorId: photos.colorId,
        lat: photos.lat,
        lng: photos.lng,
        userId: photos.userId,
      })
      .from(photos)
      .where(
        and(
          gte(photos.takenAt, since),
          isNotNull(photos.lat),
          isNotNull(photos.lng),
          isNull(photos.deletedAt),
        ),
      );
    const geo = rows.filter((r) => r.lat != null && r.lng != null);

    /* 颜色榜（前 3） */
    const byColor = new Map<string, number>();
    for (const r of geo) byColor.set(r.colorId, (byColor.get(r.colorId) ?? 0) + 1);
    const topColors = [...byColor.entries()]
      .map(([colorId, count]) => ({ colorId, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    /* 网格聚类 */
    const GRID = 0.01;
    const cells = new Map<
      string,
      { lat: number; lng: number; total: number; byColor: Map<string, number> }
    >();
    for (const r of geo) {
      const glat = Math.round(r.lat! / GRID) * GRID;
      const glng = Math.round(r.lng! / GRID) * GRID;
      const key = `${glat},${glng}`;
      if (!cells.has(key)) {
        cells.set(key, { lat: glat, lng: glng, total: 0, byColor: new Map() });
      }
      const c = cells.get(key)!;
      c.total += 1;
      c.byColor.set(r.colorId, (c.byColor.get(r.colorId) ?? 0) + 1);
    }
    const cellList = [...cells.values()].map((c) => {
      const [colorId, count] = [...c.byColor.entries()].sort((a, b) => b[1] - a[1])[0];
      return { lat: c.lat, lng: c.lng, colorId, count, total: c.total };
    });

    /* 最强街区：单格主导色张数最多 */
    const hotspot = cellList.length
      ? cellList.reduce((a, b) => (b.count > a.count ? b : a))
      : null;

    return {
      totalPhotos: geo.length,
      walkers: new Set(geo.map((r) => r.userId)).size,
      colorKinds: new Set(geo.map((r) => r.colorId)).size,
      topColors,
      hotspot,
      cells: cellList,
    };
  }),
});
