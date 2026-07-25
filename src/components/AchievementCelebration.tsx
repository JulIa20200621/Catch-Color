import { motion } from 'framer-motion';
import { Gift, PartyPopper } from 'lucide-react';
import { Button } from 'animal-island-ui';
import AchIcon from '@/components/AchIcon';
import { TIER_META, type AchievementDef } from '@contracts/achievements';

/** 成就解锁庆祝弹窗（拍照 / PK / 加好友等触发，可一次展示多个） */
export default function AchievementCelebration({
  items,
  onClose,
}: {
  items: AchievementDef[];
  onClose: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-[1200] flex items-center justify-center bg-[#3b3b3e]/45 px-8 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ scale: 0.6, y: 80, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 18 }}
        className="max-h-[80%] w-full max-w-[330px] overflow-y-auto rounded-[26px] bg-[#fdfbf2] p-6 text-center shadow-float no-scrollbar"
      >
        <motion.p
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1, type: 'spring', stiffness: 280, damping: 12 }}
          className="flex items-center justify-center gap-1.5 font-round text-[15px] font-bold text-[#3b3b3e]"
        >
          <PartyPopper size={17} color="#e59266" />
          解锁新成就！
        </motion.p>

        <div className="mt-4 space-y-3">
          {items.map((a, i) => {
            const tier = TIER_META[a.tier];
            return (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.2 + i * 0.15, type: 'spring', stiffness: 240, damping: 16 }}
                className="rounded-2xl bg-white/70 px-4 py-4"
              >
                <motion.span
                  initial={{ scale: 0, rotate: -30 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.3 + i * 0.15, type: 'spring', stiffness: 300, damping: 10 }}
                  className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
                  style={{ background: tier.bg }}
                >
                  <AchIcon name={a.icon} size={27} color={tier.color} />
                </motion.span>
                <span
                  className="mt-2 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold"
                  style={{ color: tier.color, background: tier.bg }}
                >
                  {tier.label}
                </span>
                <p className="mt-1.5 font-round text-[14px] font-bold text-[#3b3b3e]">{a.name}</p>
                <p className="mt-0.5 text-[10px] font-medium text-[#9d9da2]">{a.desc}</p>
                {a.reward && (
                  <p className="mt-1.5 flex items-center justify-center gap-1 rounded-full bg-[#f9efd0] px-2 py-1 text-[10px] font-semibold text-[#b8860b]">
                    <Gift size={11} strokeWidth={2.2} />
                    {a.reward}
                  </p>
                )}
              </motion.div>
            );
          })}
        </div>

        <div className="mt-5">
          <Button type="primary" block onClick={onClose}>
            太棒了！
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}
