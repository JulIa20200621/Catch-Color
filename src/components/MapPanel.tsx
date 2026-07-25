import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Layers, Sparkles, Undo2, Users } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Card, Button } from 'animal-island-ui';
import PhotoDetail from '@/components/PhotoDetail';
import { TRACK_COLORS, type EnrichedPhoto } from '@/data/photos';
import { getColor } from '@/data/colors';
import { usePhotos } from '@/hooks/usePhotos';
import { trpc } from '@/providers/trpc';
import { pathDistanceKm, reverseGeocode, wgs84ToGcj02, type GeoPoint } from '@/lib/geo';
import PhotoThumb from './PhotoThumb';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 最近 7 天（0 = 今天） */
function recentDays(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return {
      dateStr: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
      md: `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
      label: `${d.getMonth() + 1}月${d.getDate()}日`,
    };
  });
}

interface TrackGroup {
  date: string;
  points: GeoPoint[];
}

/** 全城热力格（0.01°≈1km 网格的主导色统计） */
interface CityCell {
  lat: number;
  lng: number;
  colorId: string;
  count: number;
  total: number;
}

/** 真实地图（高德瓦片）：轨迹折线 + 颜色拍摄点；可选全城热力层；默认锁定以保证页面可滑动 */
function RealMap({
  groups,
  photos,
  merge,
  onPreview,
  cityCells,
  hotspot,
}: {
  groups: TrackGroup[];
  photos: EnrichedPhoto[];
  merge: boolean;
  onPreview: (p: EnrichedPhoto) => void;
  cityCells?: CityCell[];
  hotspot?: CityCell | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [locked, setLocked] = useState(true);

  /* 初始化地图（仅一次） */
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      touchZoom: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
    });
    // 高德瓦片：国内加载快；坐标系 GCJ-02，轨迹/拍摄点入图前需转换
    L.tileLayer(
      'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
      { subdomains: ['1', '2', '3', '4'], maxZoom: 18 },
    ).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  /* 数据图层：轨迹 + 拍摄点 */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    const all: [number, number][] = [];
    const conv = (p: GeoPoint): [number, number] => {
      const g = wgs84ToGcj02(p.lat, p.lng);
      return [g.lat, g.lng];
    };

    groups.forEach((g, gi) => {
      const color = merge ? TRACK_COLORS[gi % TRACK_COLORS.length] : '#5aa76e';
      if (g.points.length >= 2) {
        const latlngs = g.points.map(conv);
        L.polyline(latlngs, {
          color,
          weight: 4,
          opacity: 0.9,
          dashArray: '2 9',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);
        // 起点（空心）/ 终点（实心）
        L.circleMarker(latlngs[0], {
          radius: 6,
          color,
          weight: 3.5,
          fillColor: '#fffdf4',
          fillOpacity: 1,
        }).addTo(layer);
        L.circleMarker(latlngs[latlngs.length - 1], {
          radius: 6,
          color: '#fffdf4',
          weight: 3,
          fillColor: color,
          fillOpacity: 1,
        }).addTo(layer);
        all.push(...latlngs);
      } else if (g.points.length === 1) {
        const ll = conv(g.points[0]);
        all.push(ll);
        L.circleMarker(ll, {
          radius: 6,
          color,
          weight: 3.5,
          fillColor: '#fffdf4',
          fillOpacity: 1,
        }).addTo(layer);
      }
    });

    photos.forEach((p) => {
      if (p.lat == null || p.lng == null) return;
      const ll = conv({ lat: p.lat, lng: p.lng });
      all.push(ll);
      const halo = L.circleMarker(ll, {
        radius: 14,
        color: p.color.hex,
        weight: 0,
        fillColor: p.color.hex,
        fillOpacity: 0.28,
      });
      const dot = L.circleMarker(ll, {
        radius: 8,
        color: '#fffdf4',
        weight: 3,
        fillColor: p.color.hex,
        fillOpacity: 1,
      });
      halo.on('click', () => onPreview(p));
      dot.on('click', () => onPreview(p));
      halo.addTo(layer);
      dot.addTo(layer);
    });

    /* 全城热力层：每格一个主导色热力圈，半径随照片数 */
    cityCells?.forEach((c) => {
      const ll = conv({ lat: c.lat, lng: c.lng });
      all.push(ll);
      const hex = getColor(c.colorId).hex;
      const r = 16 + Math.min(c.total, 10) * 3;
      L.circleMarker(ll, {
        radius: r + 8,
        color: hex,
        weight: 0,
        fillColor: hex,
        fillOpacity: 0.14,
      }).addTo(layer);
      L.circleMarker(ll, {
        radius: r,
        color: hex,
        weight: 2,
        fillColor: hex,
        fillOpacity: 0.34,
      }).addTo(layer);
    });

    /* 最热街区高亮：双层描边星标 */
    if (hotspot) {
      const ll = conv({ lat: hotspot.lat, lng: hotspot.lng });
      all.push(ll);
      const hex = getColor(hotspot.colorId).hex;
      const star = L.marker(ll, {
        interactive: false,
        icon: L.divIcon({
          className: '',
          html: `<div style="font-size:22px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.35));transform:translate(-50%,-50%)">⭐</div>`,
          iconSize: [22, 22],
        }),
      });
      star.addTo(layer);
      L.circleMarker(ll, {
        radius: 26,
        color: hex,
        weight: 2.5,
        dashArray: '4 5',
        fill: false,
      }).addTo(layer);
    }

    if (all.length === 1) {
      map.setView(all[0], 16);
    } else if (all.length > 1) {
      map.fitBounds(L.latLngBounds(all), { padding: [40, 40] });
    }
    return () => {
      map.removeLayer(layer);
    };
  }, [groups, photos, merge, onPreview, cityCells, hotspot]);

  /* 锁定 / 解锁地图交互 */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    [map.dragging, map.touchZoom, map.scrollWheelZoom, map.doubleClickZoom].forEach((h) =>
      locked ? h.disable() : h.enable(),
    );
  }, [locked]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
      <span className="pointer-events-none absolute bottom-1 right-2 z-[1000] text-[8px] font-medium text-[#3b3b3e]/50">
        © 高德地图
      </span>
      {locked ? (
        <button
          onClick={() => setLocked(false)}
          className="absolute inset-0 z-[1001] flex items-end justify-center pb-8"
          aria-label="启用地图拖动"
        >
          <span className="pointer-events-none rounded-full bg-[#3b3b3e]/75 px-3.5 py-1.5 text-[10px] font-medium text-white/95 backdrop-blur-sm">
            地图已锁定 · 点一下就能拖动缩放 🗺️
          </span>
        </button>
      ) : (
        <button
          onClick={() => setLocked(true)}
          className="absolute bottom-3 left-3 z-[1001] rounded-full bg-[#3b3b3e]/75 px-3 py-1.5 text-[10px] font-medium text-white/95 backdrop-blur-sm"
        >
          🔒 锁定地图
        </button>
      )}
    </div>
  );
}

/** 地图面板：真实地图（高德）+ 真实 GPS 轨迹 + 真实拍摄点 + 当日概要 + 本周全城热力 */
export default function MapPanel() {
  const [dayIdx, setDayIdx] = useState(0);
  const [merge, setMerge] = useState(false);
  const [city, setCity] = useState(false); // 全城热力视图
  const [hotspotPlace, setHotspotPlace] = useState<string | null>(null);
  const [preview, setPreview] = useState<EnrichedPhoto | null>(null);
  const [detail, setDetail] = useState<EnrichedPhoto | null>(null);
  const { photos } = usePhotos();

  const roadQuery = trpc.track.colorRoad.useQuery();
  const road = roadQuery.data;

  /* 最热街区的真实地名（异步解析） */
  useEffect(() => {
    setHotspotPlace(null);
    const hs = road?.hotspot;
    if (!hs) return;
    let alive = true;
    reverseGeocode(hs.lat, hs.lng).then((name) => {
      if (alive) setHotspotPlace(name);
    });
    return () => {
      alive = false;
    };
  }, [road?.hotspot?.lat, road?.hotspot?.lng]);

  const days = useMemo(() => recentDays(7), []);
  const day = days[dayIdx];

  const trackQuery = trpc.track.list.useQuery(
    { date: day.dateStr },
    { enabled: !merge && !city },
  );
  const recentQuery = trpc.track.recent.useQuery(
    { days: 3 },
    { enabled: merge && !city },
  );

  const points: GeoPoint[] = useMemo(() => trackQuery.data ?? [], [trackQuery.data]);
  const photosOfDay = useMemo(() => photos.filter((p) => p.date === day.md), [photos, day.md]);
  const geoPhotosOfDay = useMemo(
    () => photosOfDay.filter((p) => p.lat != null && p.lng != null),
    [photosOfDay],
  );

  /* 合并模式：最近 3 天 */
  const mergeGroups: TrackGroup[] = useMemo(() => recentQuery.data ?? [], [recentQuery.data]);
  const mergeMds = useMemo(
    () => new Set(mergeGroups.map((g) => g.date.slice(5))),
    [mergeGroups],
  );
  const mergeGeoPhotos = useMemo(
    () => photos.filter((p) => p.lat != null && p.lng != null && mergeMds.has(p.date)),
    [photos, mergeMds],
  );

  /* 概要统计（全部真实计算） */
  const stats = merge
    ? {
        distance: mergeGroups.reduce((s, g) => s + pathDistanceKm(g.points), 0),
        photoCount: mergeGeoPhotos.length || photos.filter((p) => mergeMds.has(p.date)).length,
        colorKinds: new Set(photos.filter((p) => mergeMds.has(p.date)).map((p) => p.colorId)).size,
      }
    : {
        distance: pathDistanceKm(points),
        photoCount: photosOfDay.length,
        colorKinds: new Set(photosOfDay.map((p) => p.colorId)).size,
      };
  stats.distance = Math.round(stats.distance * 100) / 100;

  /* 有无真实地理数据 */
  const hasData = city
    ? (road?.cells.length ?? 0) > 0
    : merge
      ? mergeGroups.some((g) => g.points.length >= 1) || mergeGeoPhotos.length > 0
      : points.length >= 1 || geoPhotosOfDay.length > 0;

  const singleGroups: TrackGroup[] = useMemo(
    () => [{ date: day.dateStr, points }],
    [day.dateStr, points],
  );
  const mapGroups = merge ? mergeGroups : singleGroups;
  const mapPhotos = merge ? mergeGeoPhotos : geoPhotosOfDay;

  return (
    <div className="flex flex-col">
      {/* 本周颜色之路（真实全城热力榜单，点击进入热力视图） */}
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        {(() => {
          const total = road?.totalPhotos ?? 0;
          const walkers = road?.walkers ?? 0;
          const hs = road?.hotspot ?? null;
          const topColor = hs ? getColor(hs.colorId) : null;
          const brewing = total > 0 && total < 10;
          return (
            <button onClick={() => total > 0 && setCity(true)} className="block w-full text-left">
              <Card color="app-blue">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#5b8ec4]">
                    <Sparkles size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-round text-[11px] font-semibold leading-snug">
                      {total === 0
                        ? '本周颜色之路 · 等你开榜'
                        : brewing
                          ? '本周颜色之路 · 榜单酝酿中'
                          : `本周颜色之路 · 全城最${topColor?.name ?? '彩'}的街区`}
                    </p>
                    <p className="mt-0.5 text-[9px] font-medium leading-snug opacity-80">
                      {total === 0
                        ? '这周还没有带定位的颜色照片，打开相机允许定位就能上榜'
                        : brewing
                          ? `${walkers} 位散步者已拍下 ${total} 张带定位照片，再攒几张就出榜`
                          : `${walkers} 位散步者 · ${total} 张照片 · 最热街区 ${hotspotPlace ?? '解析中…'}（${hs?.count ?? 0} 张${topColor?.name ?? ''}）`}
                    </p>
                  </div>
                  <div className="flex shrink-0 -space-x-2">
                    {(road?.topColors ?? []).map((c) => (
                      <span
                        key={c.colorId}
                        className="flex h-9 w-9 items-center justify-center rounded-full font-round text-[11px] font-bold text-white ring-2 ring-white"
                        style={{ background: getColor(c.colorId).hex, textShadow: '0 1px 2px rgba(0,0,0,0.35)' }}
                      >
                        {c.count}
                      </span>
                    ))}
                  </div>
                </div>
                {total > 0 && (
                  <p className="mt-1.5 text-right text-[9px] font-semibold text-[#5b8ec4]">点我看全城热力 →</p>
                )}
              </Card>
            </button>
          );
        })()}
      </motion.div>

      {/* 当日概要（真实数据） */}
      <div className="mt-3">
        <Card>
          <div className="grid grid-cols-3 py-0.5 text-center">
            {(city
              ? [
                  { v: `${road?.walkers ?? 0}`, u: '位', label: '散步者' },
                  { v: `${road?.totalPhotos ?? 0}`, u: '张', label: '全城照片' },
                  { v: `${road?.colorKinds ?? 0}`, u: '种', label: '全城颜色' },
                ]
              : [
                  { v: `${stats.distance}`, u: 'km', label: '散步距离' },
                  { v: `${stats.photoCount}`, u: '张', label: '拍照张数' },
                  { v: `${stats.colorKinds}`, u: '种', label: '捕捉颜色' },
                ]
            ).map((s, i) => (
              <div key={s.label} className={i > 0 ? 'border-l border-black/10' : ''}>
                <p className="font-round text-lg font-semibold">
                  {s.v}
                  <span className="ml-0.5 text-[10px] font-medium opacity-60">{s.u}</span>
                </p>
                <p className="mt-0.5 text-[10px] font-medium opacity-70">{s.label}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* 日期切换 / 合并提示 */}
      <div className="mt-3 flex items-center justify-between">
        <motion.button
          whileTap={{ scale: 0.85 }}
          onClick={() => setDayIdx((i) => Math.min(days.length - 1, i + 1))}
          disabled={merge || city || dayIdx === days.length - 1}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e] disabled:opacity-30"
        >
          <ChevronLeft size={15} />
        </motion.button>
        <span className="font-round text-[14px] font-semibold text-[#3b3b3e]">
          {city ? '本周 · 全城颜色热力' : merge ? '最近 3 天 · 合并视图' : dayIdx === 0 ? `今天 · ${day.label}` : day.label}
        </span>
        <motion.button
          whileTap={{ scale: 0.85 }}
          onClick={() => setDayIdx((i) => Math.max(0, i - 1))}
          disabled={merge || city || dayIdx === 0}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e] disabled:opacity-30"
        >
          <ChevronRight size={15} />
        </motion.button>
      </div>

      {/* 地图主体（真实地图 API） */}
      <div className="relative mt-3 h-[400px] shrink-0 overflow-hidden rounded-2xl" style={{ background: '#eef0dc' }}>
        {hasData ? (
          <RealMap
            groups={city ? [] : mapGroups}
            photos={city ? [] : mapPhotos}
            merge={merge}
            onPreview={setPreview}
            cityCells={city ? (road?.cells ?? []) : undefined}
            hotspot={city ? (road?.hotspot ?? null) : undefined}
          />
        ) : (
          <>
            {/* 无数据时的装饰街景 */}
            <svg viewBox="0 0 340 520" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
              <rect x="24" y="30" width="126" height="90" rx="20" fill="#f8f3e0" />
              <rect x="192" y="70" width="118" height="84" rx="20" fill="#fdf9ea" />
              <rect x="42" y="330" width="98" height="88" rx="20" fill="#fdf9ea" />
              <rect x="212" y="380" width="106" height="104" rx="20" fill="#f8f3e0" />
              <path d="M 0 250 C 80 232, 150 268, 220 252 S 320 238, 340 246 L 340 286 C 260 272, 180 300, 100 288 S 20 280, 0 288 Z" fill="#c4e2da" />
              <path d="M 0 190 L 340 172" stroke="#fffdf4" strokeWidth="13" strokeLinecap="round" />
              <path d="M 168 0 L 178 520" stroke="#fffdf4" strokeWidth="11" strokeLinecap="round" />
              <path d="M 0 440 L 340 456" stroke="#fffdf4" strokeWidth="11" strokeLinecap="round" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-10 text-center">
              <span className="text-3xl">🐾</span>
              <p className="text-[12px] font-semibold text-[#3b3b3e]/70">
                {city ? '全城本周还没有带定位的照片' : merge ? '最近 3 天还没有真实足迹' : '这一天还没有真实足迹'}
              </p>
              <p className="text-[10px] font-medium text-[#9d9da2]">
                打开相机并允许定位，走过的路线就会画在真实地图上
              </p>
            </div>
          </>
        )}

        {/* 点位缩略图预览 */}
        <AnimatePresence>
          {preview && (
            <motion.button
              initial={{ opacity: 0, y: 16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22 }}
              onClick={() => {
                setDetail(preview);
                setPreview(null);
              }}
              className="absolute bottom-4 left-1/2 z-[1100] w-44 -translate-x-1/2 rounded-xl bg-white p-2 pb-2.5 shadow-float"
            >
              <PhotoThumb photo={preview} className="aspect-[4/3] w-full rounded-lg" />
              <p className="mt-1.5 truncate px-0.5 text-left font-round text-[11px] font-semibold text-[#3b3b3e]">
                {preview.title}
              </p>
              {preview.location !== '未记录位置' && (
                <p className="truncate px-0.5 text-left text-[9px] font-medium text-[#9d9da2]">
                  📍 {preview.location}
                </p>
              )}
              <p className="px-0.5 text-left text-[9px] font-medium text-[#9d9da2]">
                {preview.time} · 点击查看大图 →
              </p>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* 底部操作 */}
      <div className="mt-3 flex gap-3">
        {city ? (
          <Button icon={<Undo2 size={14} />} block onClick={() => setCity(false)}>
            返回我的足迹
          </Button>
        ) : (
          <>
            <Button
              type={merge ? 'primary' : 'default'}
              icon={<Layers size={14} />}
              block
              onClick={() => setMerge((v) => !v)}
            >
              {merge ? '合并轨迹：开' : '合并轨迹'}
            </Button>
            <Button
              type={city ? 'primary' : 'default'}
              icon={<Users size={14} />}
              block
              onClick={() => setCity(true)}
            >
              全城热力
            </Button>
          </>
        )}
      </div>

      {/* 全屏照片详情 */}
      <AnimatePresence>
        {detail && <PhotoDetail photo={detail} onClose={() => setDetail(null)} />}
      </AnimatePresence>
    </div>
  );
}
