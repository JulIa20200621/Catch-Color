import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flag, Footprints } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Button, Notification } from 'animal-island-ui';
import { trpc } from '@/providers/trpc';
import { wgs84ToGcj02, type GeoPoint } from '@/lib/geo';
import { getColor } from '@/data/colors';
import AchievementCelebration from '@/components/AchievementCelebration';
import type { AchievementDef } from '@contracts/achievements';

const ME_COLOR = '#5aa76e';
const OP_COLOR = '#e59266';

interface SideState {
  id: number;
  name: string;
  avatar: string | null;
  photoCount: number;
  colorCount: number;
  geoPhotos: { id: number; colorId: string; lat: number | null; lng: number | null }[];
  track: GeoPoint[];
}

/** 双人实时地图：我方绿色轨迹、对方橙色轨迹、各自颜色拍摄点 */
function DuelMap({ me, op }: { me: SideState; op: SideState }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
    });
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

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    const all: [number, number][] = [];
    const conv = (p: GeoPoint): [number, number] => {
      const g = wgs84ToGcj02(p.lat, p.lng);
      return [g.lat, g.lng];
    };

    const drawSide = (side: SideState, color: string) => {
      if (side.track.length >= 2) {
        const latlngs = side.track.map(conv);
        L.polyline(latlngs, {
          color,
          weight: 4,
          opacity: 0.9,
          dashArray: '2 9',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);
        L.circleMarker(latlngs[0], {
          radius: 6, color, weight: 3.5, fillColor: '#fffdf4', fillOpacity: 1,
        }).addTo(layer);
        all.push(...latlngs);
      } else if (side.track.length === 1) {
        const ll = conv(side.track[0]);
        all.push(ll);
        L.circleMarker(ll, { radius: 6, color, weight: 3.5, fillColor: '#fffdf4', fillOpacity: 1 }).addTo(layer);
      }
      side.geoPhotos.forEach((p) => {
        if (p.lat == null || p.lng == null) return;
        const ll = conv({ lat: p.lat, lng: p.lng });
        all.push(ll);
        const hex = getColor(p.colorId).hex;
        L.circleMarker(ll, {
          radius: 12, color: hex, weight: 0, fillColor: hex, fillOpacity: 0.25,
        }).addTo(layer);
        L.circleMarker(ll, {
          radius: 7, color: '#fffdf4', weight: 2.5, fillColor: hex, fillOpacity: 1,
        }).addTo(layer);
      });
    };

    drawSide(me, ME_COLOR);
    drawSide(op, OP_COLOR);

    if (all.length === 1) {
      map.setView(all[0], 16);
    } else if (all.length > 1) {
      map.fitBounds(L.latLngBounds(all), { padding: [40, 40] });
    }
    return () => {
      map.removeLayer(layer);
    };
  }, [me, op]);

  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
      <span className="pointer-events-none absolute bottom-1 right-2 z-[1000] text-[8px] font-medium text-[#3b3b3e]/50">
        © 高德地图
      </span>
    </div>
  );
}

/** 迷你头像（emoji / 图片 / 首字） */
function MiniAvatar({ name, avatar, ring }: { name: string; avatar: string | null; ring: string }) {
  if (avatar && (avatar.startsWith('http') || avatar.startsWith('/'))) {
    return (
      <img
        src={avatar}
        alt={name}
        className="h-9 w-9 rounded-full bg-white object-contain"
        style={{ boxShadow: `0 0 0 2.5px ${ring}` }}
      />
    );
  }
  return (
    <span
      className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-base"
      style={{ boxShadow: `0 0 0 2.5px ${ring}` }}
    >
      {avatar ?? name.slice(0, 1)}
    </span>
  );
}

const fmtDuration = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

/** PK 战场：双人地图实时比拼，手动结束记战绩 */
export default function BattleArena({
  battleId,
  myId,
  onClose,
}: {
  battleId: number;
  myId: number;
  onClose: () => void;
}) {
  const stateQuery = trpc.battle.state.useQuery(
    { battleId },
    { refetchInterval: 5000 },
  );
  const finishMut = trpc.battle.finish.useMutation({
    onSuccess: (res) => {
      stateQuery.refetch();
      if (res.newAchievements?.length) setNewAch(res.newAchievements);
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });
  const [confirming, setConfirming] = useState(false);
  const [newAch, setNewAch] = useState<AchievementDef[] | null>(null);

  /* 本地秒表 */
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const s = stateQuery.data;
  const startedAtMs = s?.startedAt ? new Date(s.startedAt).getTime() : null;
  const elapsedSec =
    s?.status === 'finished'
      ? (s.durationSec ?? 0)
      : startedAtMs
        ? Math.max(0, Math.floor((now - startedAtMs) / 1000))
        : 0;

  const finished = s?.status === 'finished';
  const iWin = finished && s?.winnerId === myId;
  const draw = finished && s?.winnerId === null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-[60] flex flex-col bg-[#f8f8f0]"
    >
      {/* 顶部：标题 + 秒表 */}
      <div className="flex items-center justify-between px-5 pt-4">
        <div>
          <p className="font-round text-[15px] font-bold text-[#3b3b3e]">
            ⚔️ 散步 PK {finished ? '· 已结束' : '进行中'}
          </p>
          <p className="mt-0.5 text-[10px] font-medium text-[#9d9da2]">
            {finished ? '战绩已记录' : '开始后拍的照片和足迹都算数'}
          </p>
        </div>
        <span className="rounded-full bg-[#3b3b3e] px-3.5 py-1.5 font-round text-[14px] font-bold tabular-nums text-white">
          {fmtDuration(elapsedSec)}
        </span>
      </div>

      {/* 双方实时比分 */}
      <div className="mt-3 flex items-center justify-between px-5">
        {s && (
          <>
            <div className="flex items-center gap-2.5">
              <MiniAvatar name={s.me.name} avatar={s.me.avatar} ring={ME_COLOR} />
              <div>
                <p className="font-round text-[12px] font-semibold text-[#3b3b3e]">{s.me.name}</p>
                <p className="text-[10px] font-medium text-[#6b6b70]">
                  📷 {s.me.photoCount} 张 · 🎨 {s.me.colorCount} 色
                </p>
              </div>
            </div>
            <span className="font-round text-lg font-bold text-[#e59266]">VS</span>
            <div className="flex items-center gap-2.5">
              <div className="text-right">
                <p className="font-round text-[12px] font-semibold text-[#3b3b3e]">{s.opponent.name}</p>
                <p className="text-[10px] font-medium text-[#6b6b70]">
                  📷 {s.opponent.photoCount} 张 · 🎨 {s.opponent.colorCount} 色
                </p>
              </div>
              <MiniAvatar name={s.opponent.name} avatar={s.opponent.avatar} ring={OP_COLOR} />
            </div>
          </>
        )}
      </div>

      {/* 双人地图 */}
      <div className="relative mx-5 mt-3 min-h-0 flex-1 overflow-hidden rounded-2xl" style={{ background: '#eef0dc' }}>
        {s ? (
          <>
            <DuelMap me={s.me} op={s.opponent} />
            {s.me.track.length === 0 && s.opponent.track.length === 0 && s.me.geoPhotos.length === 0 && s.opponent.geoPhotos.length === 0 && (
              <div className="pointer-events-none absolute inset-x-0 top-4 z-[1000] flex justify-center">
                <p className="rounded-full bg-[#3b3b3e]/70 px-4 py-1.5 text-[10px] font-medium text-white/90 backdrop-blur-sm">
                  <Footprints size={11} className="mr-1 inline" />
                  去相机页开拍并允许定位，足迹就会出现在这里
                </p>
              </div>
            )}
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-[12px] font-medium text-[#9d9da2]">
            战场加载中…
          </div>
        )}
      </div>

      {/* 底部操作 */}
      <div className="px-5 pb-8 pt-3">
        {finished ? (
          <Button type="primary" block onClick={onClose}>
            返回伙伴页
          </Button>
        ) : (
          <div className="flex gap-3">
            <Button block onClick={onClose}>
              最小化
            </Button>
            <Button
              type="primary"
              block
              icon={<Flag size={14} />}
              onClick={() => setConfirming(true)}
            >
              结束 PK
            </Button>
          </div>
        )}
      </div>

      {/* 战绩卡 */}
      <AnimatePresence>
        {finished && s && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 z-[1100] flex items-center justify-center bg-[#3b3b3e]/30 px-8 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.7, y: 60, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 240, damping: 20 }}
              className="w-full max-w-[320px] rounded-[24px] bg-[#fdfbf2] p-6 text-center shadow-float"
            >
              <motion.p
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 14 }}
                className="text-4xl"
              >
                {draw ? '🤝' : iWin ? '🎉' : '💪'}
              </motion.p>
              <p className="mt-2 font-round text-lg font-bold text-[#3b3b3e]">
                {draw ? '势均力敌，平局！' : iWin ? '你赢啦！' : `${s.opponent.name} 小胜一筹`}
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#9d9da2]">
                用时 {fmtDuration(elapsedSec)}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  { side: s.me, color: ME_COLOR, label: '你' },
                  { side: s.opponent, color: OP_COLOR, label: s.opponent.name },
                ].map(({ side, color, label }) => (
                  <div key={label} className="rounded-2xl bg-white/70 px-3 py-3">
                    <p className="font-round text-[11px] font-semibold" style={{ color }}>
                      {label}
                    </p>
                    <p className="mt-1 font-round text-xl font-bold text-[#3b3b3e]">
                      {side.photoCount}
                      <span className="ml-0.5 text-[10px] font-medium opacity-60">张</span>
                    </p>
                    <p className="text-[10px] font-medium text-[#9d9da2]">🎨 {side.colorCount} 种颜色</p>
                  </div>
                ))}
              </div>
              <div className="mt-5">
                <Button type="primary" block onClick={onClose}>
                  收下战绩
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 成就解锁庆祝 */}
      <AnimatePresence>
        {newAch && <AchievementCelebration items={newAch} onClose={() => setNewAch(null)} />}
      </AnimatePresence>

      {/* 结束确认 */}
      <AnimatePresence>
        {confirming && !finished && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[1100] flex items-center justify-center bg-[#3b3b3e]/30 px-10 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-full max-w-[300px] rounded-[24px] bg-[#fdfbf2] p-6 text-center shadow-float"
            >
              <p className="font-round text-[15px] font-bold text-[#3b3b3e]">现在结束 PK？</p>
              <p className="mt-2 text-[11px] font-medium leading-relaxed text-[#6b6b70]">
                结束后会记录用时、双方拍的照片张数与颜色种数，多者获胜
              </p>
              <div className="mt-5 flex gap-3">
                <Button block onClick={() => setConfirming(false)}>
                  再逛逛
                </Button>
                <Button
                  type="primary"
                  block
                  disabled={finishMut.isPending}
                  onClick={() => {
                    setConfirming(false);
                    finishMut.mutate({ battleId });
                  }}
                >
                  {finishMut.isPending ? '结算中…' : '结束并结算'}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
