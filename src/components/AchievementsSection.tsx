import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Gift } from 'lucide-react';
import { Title } from 'animal-island-ui';
import AchIcon from '@/components/AchIcon';
import { trpc } from '@/providers/trpc';
import {
  GROUP_META,
  TIER_META,
  type AchievementDef,
  type AchievementGroup,
} from '@contracts/achievements';

interface AchItem extends AchievementDef {
  unlocked: boolean;
  progress: number;
}

const GROUP_ORDER: AchievementGroup[] = ['beginner', 'collection', 'social', 'master', 'hidden'];

function AchCard({ a, index }: { a: AchItem; index: number }) {
  const tier = TIER_META[a.tier];
  const isHiddenLocked = a.group === 'hidden' && !a.unlocked;
  const pct = a.goal > 0 ? Math.min(100, Math.round((a.progress / a.goal) * 100)) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03, duration: 0.25 }}
      className={`rounded-2xl px-3.5 py-3 ${
        a.unlocked ? 'bg-white/75' : 'bg-white/40'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* 徽章图标 */}
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
            a.unlocked ? '' : 'opacity-40'
          }`}
          style={{ background: tier.bg }}
        >
          {isHiddenLocked ? (
            <AchIcon name="CircleHelp" size={20} color="#9d9da2" />
          ) : (
            <AchIcon name={a.icon} size={20} color={tier.color} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className={`font-round text-[12px] font-bold ${a.unlocked ? 'text-[#3b3b3e]' : 'text-[#9d9da2]'}`}>
              {isHiddenLocked ? '？？？' : a.name}
            </p>
            <span
              className="rounded-full px-1.5 py-px text-[8px] font-bold"
              style={{ color: tier.color, background: tier.bg }}
            >
              {tier.label}
            </span>
          </div>
          <p className="mt-0.5 text-[10px] font-medium text-[#9d9da2]">
            {isHiddenLocked ? '继续探索，它会悄悄出现' : a.desc}
          </p>
          {!isHiddenLocked && a.reward && (
            <p className={`mt-0.5 flex items-center gap-1 text-[9px] font-semibold ${a.unlocked ? 'text-[#b8860b]' : 'text-[#c2bda9]'}`}>
              <Gift size={10} strokeWidth={2.2} />
              {a.reward}
            </p>
          )}
        </div>
        {a.unlocked ? (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#8ac68a]">
            <Check size={12} color="#fff" strokeWidth={3} />
          </span>
        ) : (
          <span className="shrink-0 font-round text-[10px] font-bold text-[#9d9da2]">
            {a.progress}/{a.goal}
          </span>
        )}
      </div>
      {/* 进度条 */}
      {!a.unlocked && a.goal > 1 && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#ece7d5]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="h-full rounded-full"
            style={{ background: tier.color }}
          />
        </div>
      )}
    </motion.div>
  );
}

/** 成就墙：每组默认只显示第一个成就，点「查看全部」弹窗看整组 */
export default function AchievementsSection() {
  const listQuery = trpc.achievement.list.useQuery();
  const items = (listQuery.data ?? []) as AchItem[];
  const unlockedCount = items.filter((i) => i.unlocked).length;
  const [openGroup, setOpenGroup] = useState<AchievementGroup | null>(null);

  const openMeta = openGroup ? GROUP_META[openGroup] : null;
  const openList = openGroup ? items.filter((i) => i.group === openGroup) : [];
  const openDone = openList.filter((i) => i.unlocked).length;

  return (
    <section className="mt-10">
      <div className="flex items-end justify-between">
        <Title size="small" color="app-yellow">成就徽章</Title>
        <span className="font-round text-[11px] font-medium text-[#9d9da2]">
          {unlockedCount} / {items.length}
        </span>
      </div>

      <div className="mt-4 space-y-4">
        {GROUP_ORDER.map((g) => {
          const meta = GROUP_META[g];
          const list = items.filter((i) => i.group === g);
          if (list.length === 0) return null;
          const done = list.filter((i) => i.unlocked).length;
          return (
            <div key={g}>
              <div className="mb-2 flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#6b6b70]">
                  <AchIcon name={meta.icon} size={13} color="#8f8a75" strokeWidth={2.2} />
                  {meta.label}
                  <span className="font-round text-[10px] font-medium text-[#b4a88e]">
                    {done}/{list.length}
                  </span>
                </p>
                {list.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setOpenGroup(g)}
                    className="rounded-full bg-white/60 px-2.5 py-1 text-[10px] font-bold text-[#8f8a75] active:scale-95"
                  >
                    查看全部 {list.length} 个 →
                  </button>
                )}
              </div>
              {/* 默认只显示该组第一个成就 */}
              <AchCard a={list[0]} index={0} />
            </div>
          );
        })}
        {items.length === 0 && (
          <p className="py-8 text-center text-[11px] font-medium text-[#9d9da2]">
            正在盘点你的成就…
          </p>
        )}
      </div>

      {/* 组详情弹窗（z-[1100]：必须压过 Leaflet pane 的 z-400~700） */}
      <AnimatePresence>
        {openGroup && openMeta && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/40 px-4 pb-6"
            onClick={() => setOpenGroup(null)}
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              className="flex max-h-[75vh] w-full max-w-sm flex-col rounded-3xl bg-[#f7f3e6] p-4 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-[#3b3b3e]">
                  <AchIcon name={openMeta.icon} size={15} color="#6b6b70" strokeWidth={2.2} />
                  {openMeta.label}
                  <span className="font-round text-[11px] font-medium text-[#b4a88e]">
                    {openDone}/{openList.length}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setOpenGroup(null)}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/70 text-[12px] font-bold text-[#8f8a75] active:scale-90"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-2 overflow-y-auto overscroll-contain pr-0.5">
                {openList.map((a, i) => (
                  <AchCard key={a.id} a={a} index={i} />
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
