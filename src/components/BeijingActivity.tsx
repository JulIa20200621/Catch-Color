import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import AchIcon from '@/components/AchIcon';
import { trpc } from '@/providers/trpc';
import { ANIMALS, SWIFT } from '@/data/animals';
import {
  BEIJING_BADGES,
  BEIJING_EVENT,
  BEIJING_THEMES,
} from '@contracts/beijing';

/**
 * 「北京行 · 红墙绿瓦间」常驻地域活动：一本四页的颜色诗集。
 * 主题色从照片像素自动判定收集；主题物在拍立得页手动标记（北京围栏内）。
 */
export default function BeijingActivity({ onClose }: { onClose: () => void }) {
  const statusQuery = trpc.event.beijingStatus.useQuery();
  const status = statusQuery.data;
  const themeState = (themeId: number) =>
    status?.themes.find((t) => t.themeId === themeId) ?? { colors: [] as string[], objects: [] as string[], done: false };
  const badgeSet = new Set(status?.badges ?? []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
      className="absolute inset-0 z-50 flex flex-col overflow-y-auto px-5 pb-10 pt-12 no-scrollbar"
      style={{ background: 'linear-gradient(180deg, #f3ece0 0%, #f8f4e8 100%)' }}
    >
      {/* ---------- 头部 ---------- */}
      <div className="flex items-start justify-between">
        <div>
          <p className="font-round text-lg font-bold text-[#7a3b2e]">{BEIJING_EVENT.title}</p>
          <p className="mt-1 max-w-[260px] text-[10px] font-medium leading-relaxed text-[#9d8a7a]">
            {BEIJING_EVENT.intro}
          </p>
        </div>
        <button
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e0d4be] bg-[#fdfbf2] text-[#7a6a5a]"
        >
          <X size={16} />
        </button>
      </div>

      {/* ---------- 诗集封面语 ---------- */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="mt-4 rounded-3xl px-5 py-4 text-center shadow-book"
        style={{ background: 'linear-gradient(135deg, #a84434, #7a3b2e)' }}
      >
        <p className="font-round text-[14px] font-bold leading-relaxed text-[#f9e8d0]">
          「{BEIJING_EVENT.slogan}」
        </p>
        <p className="mt-1.5 text-[9px] font-medium leading-relaxed text-[#e8c9a8]">
          {BEIJING_EVENT.slogan2}
        </p>
        <p className="mt-2 font-round text-[10px] font-semibold text-[#f3d9a8]">
          已集齐 {status?.doneCount ?? 0} / 4 页诗笺
        </p>
      </motion.div>

      {/* ---------- 四页诗笺 ---------- */}
      {BEIJING_THEMES.map((theme, ti) => {
        const st = themeState(theme.id);
        const outfitAnimal = ANIMALS.find((a) => a.id === theme.outfitAnimalId);
        return (
          <motion.section
            key={theme.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + ti * 0.08 }}
            className="mt-4 rounded-3xl border border-[#e8dcc4] bg-[#fdfaf0] p-4 shadow-sm"
          >
            {/* 页眉 */}
            <div className="flex items-baseline justify-between">
              <p className="font-round text-[13px] font-bold text-[#7a3b2e]">
                第{'一二三四'[ti]}页 · {theme.title}
              </p>
              {st.done && (
                <span className="rounded-full bg-[#a84434] px-2 py-0.5 text-[8px] font-bold text-[#f9e8d0]">
                  已集齐
                </span>
              )}
            </div>
            <p className="mt-1 text-[10px] font-medium italic leading-relaxed text-[#a89a85]">{theme.poem}</p>

            {/* 主题色：墨迹收集 */}
            <div className="mt-3 flex items-center gap-3">
              {theme.colors.map((c) => {
                const got = st.colors.includes(c.key);
                return (
                  <div key={c.key} className="flex flex-col items-center gap-1">
                    <motion.span
                      animate={got ? { scale: [0.6, 1.1, 1] } : {}}
                      className={`flex h-9 w-9 items-center justify-center rounded-full ${
                        got ? '' : 'border border-dashed border-[#d8c9a8]'
                      }`}
                      style={got ? { background: `radial-gradient(circle at 35% 30%, ${c.displayHex}, ${c.displayHex}dd 60%, ${c.displayHex}88)` } : undefined}
                    >
                      {!got && <span className="text-[10px] text-[#c9ba88]">?</span>}
                    </motion.span>
                    <span className={`text-[9px] font-semibold ${got ? 'text-[#7a3b2e]' : 'text-[#c2b394]'}`}>
                      {got ? c.name : '？？'}
                    </span>
                  </div>
                );
              })}
              <span className="ml-auto font-round text-[9px] font-medium text-[#b4a88e]">
                {st.colors.length}/{theme.colors.length} 色
              </span>
            </div>

            {/* 主题物：贴纸格 */}
            <div className="mt-3 border-t border-dashed border-[#e8dcc4] pt-2.5">
              <p className="text-[9px] font-bold text-[#a89a85]">主题风物（在北京拍到后手动标记）</p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {theme.objects.map((o) => {
                  const got = st.objects.includes(o.key);
                  return (
                    <div
                      key={o.key}
                      className={`flex flex-col items-center rounded-xl py-2 ${
                        got ? 'bg-[#f4ead2]' : 'bg-[#f7f2e4]'
                      }`}
                    >
                      <span className={`text-[17px] ${got ? '' : 'opacity-25 grayscale'}`}>
                        {got ? o.sticker : '❔'}
                      </span>
                      <span className={`mt-0.5 text-[8px] font-semibold ${got ? 'text-[#7a5a2e]' : 'text-[#c2b394]'}`}>
                        {got ? o.name : '？？'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 主题奖励 */}
            <p className="mt-2.5 flex items-center gap-1 text-[9px] font-semibold text-[#b08a3e]">
              🎀 集齐本页主题色 → {outfitAnimal?.name ?? ''}限定装扮「{theme.outfitName}」
              {st.done && <span className="text-[#8ac68a]">· 已获得</span>}
            </p>
          </motion.section>
        );
      })}

      {/* ---------- 徽章墙 ---------- */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="mt-4 rounded-3xl border border-[#e8dcc4] bg-[#fdfaf0] p-4"
      >
        <p className="font-round text-[12px] font-bold text-[#7a3b2e]">诗笺徽章</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {BEIJING_BADGES.map((b) => {
            const got = badgeSet.has(b.id);
            return (
              <div
                key={b.id}
                className={`flex flex-col items-center rounded-2xl px-1 py-2.5 text-center ${
                  got ? 'bg-[#f4ead2]' : 'bg-[#f7f2e4]'
                }`}
                title={b.desc}
              >
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full"
                  style={{ background: got ? '#a84434' : '#e8e0cc' }}
                >
                  <AchIcon name={b.icon} size={17} color={got ? '#f9e8d0' : '#b4a88e'} />
                </span>
                <span className={`mt-1 text-[9px] font-bold ${got ? 'text-[#7a3b2e]' : 'text-[#c2b394]'}`}>
                  {got ? b.name : '？？'}
                </span>
              </div>
            );
          })}
        </div>
      </motion.section>

      {/* ---------- 大满贯：京城小雨燕 ---------- */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.58 }}
        className="relative mt-4 flex items-center gap-3 overflow-hidden rounded-3xl px-4 py-3.5"
        style={{
          background: status?.swiftUnlocked
            ? 'linear-gradient(120deg, #fdf3d8, #f9e3ae, #fdf3d8)'
            : 'rgba(255,255,255,0.55)',
        }}
      >
        {status?.swiftUnlocked && (
          <motion.span
            className="pointer-events-none absolute inset-0"
            animate={{ x: ['-100%', '100%'] }}
            transition={{ repeat: Infinity, duration: 2.6, ease: 'linear' }}
            style={{ background: 'linear-gradient(100deg, transparent 30%, rgba(255,255,255,0.65) 50%, transparent 70%)' }}
          />
        )}
        <img
          src={SWIFT.img}
          alt={SWIFT.name}
          className={`h-16 w-16 shrink-0 object-contain ${status?.swiftUnlocked ? '' : 'opacity-25 grayscale'}`}
        />
        <div className="min-w-0 flex-1">
          <p className={`font-round text-[12px] font-bold ${status?.swiftUnlocked ? 'text-[#8a6d1f]' : 'text-[#b4a88e]'}`}>
            {status?.swiftUnlocked ? `✨ ${SWIFT.name}` : '？？？'}
          </p>
          <p className={`mt-0.5 text-[9px] font-medium leading-relaxed ${status?.swiftUnlocked ? 'text-[#a8894a]' : 'text-[#c2b394]'}`}>
            {status?.swiftUnlocked
              ? '它已经在「小动物」页等你啦，还能喂彩团哦'
              : '集齐四页诗笺的全部主题色，京城小雨燕就会飞来陪你散步'}
          </p>
        </div>
      </motion.section>

      <p className="mt-4 text-center text-[9px] font-medium text-[#b4a88e]">
        在北京拍到主题色时，拍立得页面会邀请你标记主题风物 🏮
      </p>
    </motion.div>
  );
}
