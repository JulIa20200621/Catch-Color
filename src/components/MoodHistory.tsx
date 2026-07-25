import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { History } from 'lucide-react';
import { Drawer } from 'animal-island-ui';
import { MOODS } from '@/data/friends';
import { trpc } from '@/providers/trpc';

/** 心情历史条目（与 diaries.listAll 返回一致） */
interface MoodEntry {
  id: number;
  date: string; // YYYY-MM-DD
  mood: number | null;
  text: string;
}

/** 把 YYYY-MM-DD 转成中文日期：7月26日 周六 */
function fmtDate(dateStr: string): { md: string; weekday: string; isToday: boolean } {
  const d = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return {
    md: `${d.getMonth() + 1}月${d.getDate()}日`,
    weekday: weekdays[d.getDay()],
    isToday,
  };
}

export default function MoodHistory({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const listQuery = trpc.diaries.listAll.useQuery(undefined, {
    enabled: open,
  });
  const entries: MoodEntry[] = listQuery.data ?? [];

  /** 本月心情分布统计（5 档） */
  const monthStats = useMemo(() => {
    const now = new Date();
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-`;
    const monthEntries = entries.filter((e) => e.date.startsWith(prefix) && e.mood !== null);
    const counts = [0, 0, 0, 0, 0];
    for (const e of monthEntries) {
      if (e.mood !== null && e.mood >= 0 && e.mood <= 4) counts[e.mood]++;
    }
    const total = monthEntries.length;
    return { counts, total };
  }, [entries]);

  /** 平均心情（用于概览） */
  const avgMood = useMemo(() => {
    if (monthStats.total === 0) return null;
    let sum = 0;
    monthStats.counts.forEach((c, i) => (sum += c * i));
    return sum / monthStats.total;
  }, [monthStats]);

  /** 有心情记录的总天数 */
  const moodDays = useMemo(
    () => entries.filter((e) => e.mood !== null).length,
    [entries],
  );

  return (
    <Drawer
      open={open}
      placement="bottom"
      height="80%"
      className="phone-drawer"
      title={
        <span className="flex items-center gap-1.5">
          <History size={14} className="text-[#9d9da2]" />
          心情轨迹
        </span>
      }
      onClose={onClose}
    >
      <div className="h-full overflow-y-auto pb-8 no-scrollbar">
        {/* 本月概览 */}
        <div className="mb-4 rounded-2xl bg-[#f4f8fc] p-3">
          <div className="flex items-center justify-between">
            <p className="font-round text-[12px] font-semibold text-[#4a6a7a]">本月心情分布</p>
            {avgMood !== null && (
              <p className="text-[10px] font-medium text-[#4a6a7a]">
                平均：{MOODS[Math.round(avgMood)].emoji} {MOODS[Math.round(avgMood)].label}
              </p>
            )}
          </div>
          {monthStats.total > 0 ? (
            <div className="mt-3 space-y-1.5">
              {MOODS.map((m, i) => {
                const count = monthStats.counts[i];
                const pct = monthStats.total > 0 ? (count / monthStats.total) * 100 : 0;
                return (
                  <div key={m.label} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-center text-[12px]">{m.emoji}</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/70">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(pct, count > 0 ? 8 : 0)}%` }}
                        transition={{ duration: 0.4, delay: i * 0.05 }}
                        className="h-full rounded-full"
                        style={{
                          background: `linear-gradient(90deg, ${moodColor(i)}, ${moodColor(i)}cc)`,
                        }}
                      />
                    </div>
                    <span className="w-4 shrink-0 text-right text-[9px] font-semibold text-[#4a6a7a]">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-center text-[10px] font-medium text-[#9d9da2]">
              本月还没有心情记录
            </p>
          )}
          <p className="mt-2 text-center text-[9px] font-medium text-[#9d9da2]">
            累计记录 {moodDays} 天的心情
          </p>
        </div>

        {/* 历史时间线 */}
        {entries.length > 0 ? (
          <div className="space-y-2">
            <p className="font-round text-[11px] font-semibold opacity-60">心情时间线</p>
            {entries.map((e, i) => {
              const mood = e.mood !== null ? MOODS[e.mood] : null;
              const { md, weekday, isToday } = fmtDate(e.date);
              return (
                <motion.div
                  key={e.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(i * 0.03, 0.4) }}
                  className="flex items-start gap-3 rounded-2xl bg-white/60 px-3 py-2.5"
                >
                  {/* 左侧日期 */}
                  <div className="w-14 shrink-0 text-center">
                    <p className="font-round text-[12px] font-bold text-[#3b3b3e]">{md}</p>
                    <p className="text-[9px] font-medium opacity-50">
                      {isToday ? '今天' : weekday}
                    </p>
                  </div>
                  {/* 分隔线 */}
                  <div className="mt-1 h-8 w-px shrink-0 bg-black/5" />
                  {/* 右侧心情 + 文字 */}
                  <div className="min-w-0 flex-1">
                    {mood ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">{mood.emoji}</span>
                        <span className="text-[11px] font-semibold text-[#3b3b3e]">{mood.label}</span>
                      </div>
                    ) : (
                      <p className="text-[11px] font-medium opacity-40">未记录心情</p>
                    )}
                    {e.text ? (
                      <p className="mt-0.5 line-clamp-2 text-[10px] font-medium leading-relaxed opacity-60">
                        {e.text}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[9px] font-medium opacity-30">—</p>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 py-10">
            <span className="text-4xl opacity-40">🌱</span>
            <p className="text-[12px] font-medium opacity-50">还没有心情记录</p>
            <p className="text-[10px] font-medium opacity-40">每天散步后记得来打个卡哦</p>
          </div>
        )}
      </div>
    </Drawer>
  );
}

/** 心情档位对应的主题色（渐变条用） */
function moodColor(i: number): string {
  const colors = ['#9bb3c9', '#b0b8c4', '#c9c4ad', '#e8c98a', '#f0a866'];
  return colors[i] ?? '#c9c4ad';
}
