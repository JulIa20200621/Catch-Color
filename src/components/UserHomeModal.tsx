import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { UserPlus, Check, Swords, Lock, Flame, Camera, Palette } from 'lucide-react';
import { Drawer, Button, Notification } from 'animal-island-ui';
import { COLORS, getColor } from '@/data/colors';
import { MOODS } from '@/data/friends';
import { trpc } from '@/providers/trpc';

/** 头像渲染：图片 URL / 本地路径 / emoji / 名字首字 */
function ProfileAvatar({ name, emoji, size = 'h-16 w-16 text-2xl' }: { name: string; emoji: string | null; size?: string }) {
  if (emoji && (emoji.startsWith('http') || emoji.startsWith('/'))) {
    return <img src={emoji} alt={name} className={`${size} shrink-0 rounded-full object-contain`} />;
  }
  return (
    <span className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-[#B2CCE2] font-semibold text-[#3b3b3e]`}>
      {emoji ?? name.slice(0, 1)}
    </span>
  );
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const fmtDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export default function UserHomeModal({
  userId,
  onClose,
}: {
  userId: number;
  onClose: () => void;
}) {
  const utils = trpc.useUtils();
  const profileQuery = trpc.profile.get.useQuery({ userId }, { enabled: userId !== null });

  const sendRequestMut = trpc.friends.sendRequest.useMutation({
    onSuccess: (res) => {
      utils.profile.get.invalidate({ userId });
      utils.friends.overview.invalidate();
      utils.friends.requests.invalidate();
      if (res.status === 'pending') {
        Notification.success({ message: '申请已发送，等对方通过吧 💌', position: 'top' });
      } else if (res.status === 'accepted') {
        Notification.success({ message: '对方也想加你，直接成为好友啦 🎉', position: 'top' });
      }
    },
  });
  const acceptMut = trpc.friends.accept.useMutation({
    onSuccess: () => {
      utils.profile.get.invalidate({ userId });
      utils.friends.overview.invalidate();
      utils.friends.requests.invalidate();
      Notification.success({ message: '已通过，一起去散步吧 🐾', position: 'top' });
    },
  });

  if (profileQuery.isLoading) {
    return (
      <Drawer open onClose={onClose} placement="bottom" height="80%" className="phone-drawer" title="个人主页">
        <div className="flex h-full items-center justify-center">
          <p className="text-[12px] font-medium opacity-60">加载中…</p>
        </div>
      </Drawer>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <Drawer open onClose={onClose} placement="bottom" height="50%" className="phone-drawer" title="个人主页">
        <div className="flex h-full items-center justify-center">
          <p className="text-[12px] font-medium opacity-60">用户不存在或加载失败</p>
        </div>
      </Drawer>
    );
  }

  const p = profileQuery.data;
  const unlockedSet = p.unlockedColors ? new Set(p.unlockedColors) : null;

  return (
    <Drawer
      open
      onClose={onClose}
      placement="bottom"
      height="85%"
      className="phone-drawer"
      title={p.isSelf ? '我的主页' : '个人主页'}
    >
      <div className="space-y-5 pb-8">
        {/* 头部：头像 + 名字 + 好友码 */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center"
        >
          <ProfileAvatar name={p.name} emoji={p.avatar} />
          <p className="mt-3 text-lg font-semibold text-[#3b3b3e]">{p.name}</p>
          {p.friendCode && (
            <p className="mt-1 font-round text-[11px] font-medium tracking-[0.2em] text-[#9d9da2]">
              ID {p.friendCode}
            </p>
          )}
          <p className="mt-0.5 text-[10px] font-medium opacity-50">
            加入于 {fmtDate(new Date(p.createdAt))}
          </p>
        </motion.div>

        {/* 操作按钮 */}
        {!p.isSelf && (
          <div className="flex gap-2">
            {p.isFriend ? (
              <>
                <Button block disabled icon={<Check size={13} />}>
                  已是好友
                </Button>
                <Button type="primary" icon={<Swords size={13} />} onClick={() => Notification.info({ message: '去伙伴页发起 PK 吧 ⚔️', position: 'top' })}>
                  PK
                </Button>
              </>
            ) : p.pendingRequest ? (
              p.pendingRequest.direction === 'outgoing' ? (
                <Button block disabled>
                  等待对方通过…
                </Button>
              ) : (
                <>
                  <Button
                    type="primary"
                    block
                    icon={<Check size={13} />}
                    disabled={acceptMut.isPending}
                    onClick={() => acceptMut.mutate({ requestId: p.pendingRequest!.requestId })}
                  >
                    通过申请
                  </Button>
                </>
              )
            ) : (
              <Button
                type="primary"
                block
                icon={<UserPlus size={13} />}
                disabled={sendRequestMut.isPending}
                onClick={() => sendRequestMut.mutate({ friendId: p.id })}
              >
                添加好友
              </Button>
            )}
          </div>
        )}

        {p.isSelf && (
          <div className="rounded-2xl bg-white/60 px-4 py-3 text-center">
            <p className="text-[11px] font-medium opacity-70">
              这是你的主页。在「我的」→ 设置 → 主页可见性 中管理展示内容
            </p>
          </div>
        )}

        {/* 统计数据 */}
        {p.stats !== null ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
            <p className="mb-2 flex items-center gap-1 font-round text-[12px] font-semibold opacity-70">
              <Flame size={13} className="text-[#e59266]" /> 散步数据
            </p>
            <div className="grid grid-cols-4 gap-2 rounded-2xl bg-white/60 py-3">
              {[
                { value: p.stats.todayColors, label: '今日色' },
                { value: p.stats.colorKinds, label: '色彩种类' },
                { value: p.stats.total, label: '照片总数' },
                { value: p.stats.streak, label: '连续天数' },
              ].map((s, i) => (
                <div key={s.label} className={`text-center ${i > 0 ? 'border-l border-black/5' : ''}`}>
                  <p className="font-round text-xl font-semibold text-[#3b3b3e]">{s.value}</p>
                  <p className="mt-1 text-[9px] font-medium opacity-60">{s.label}</p>
                </div>
              ))}
            </div>
          </motion.div>
        ) : (
          <PrivacyHint icon={<Flame size={13} />} label="散步数据" />
        )}

        {/* 专属色盘 */}
        {unlockedSet !== null ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <p className="mb-2 flex items-center gap-1 font-round text-[12px] font-semibold opacity-70">
              <Palette size={13} /> 专属色盘
            </p>
            <div className="rounded-2xl bg-white/60 px-3 py-3">
              <div className="grid grid-cols-6 gap-x-2 gap-y-2">
                {COLORS.map((c) => {
                  const unlocked = unlockedSet.has(c.id);
                  return (
                    <div key={c.id} className="flex flex-col items-center gap-1">
                      <span
                        className={`h-8 w-8 rounded-full border border-black/[0.05] ${unlocked ? '' : 'grayscale'}`}
                        style={{
                          background: `linear-gradient(145deg, ${c.hex}, ${c.soft})`,
                          opacity: unlocked ? 1 : 0.25,
                        }}
                      >
                        {!unlocked && <span className="flex h-full w-full items-center justify-center text-[9px]">🔒</span>}
                      </span>
                      <span className={`text-[7px] font-medium ${unlocked ? 'opacity-70' : 'opacity-30'}`}>
                        {c.name.slice(0, 2)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-center text-[9px] font-medium opacity-50">
                已解锁 {unlockedSet.size} / 12 色
              </p>
            </div>
          </motion.div>
        ) : (
          <PrivacyHint icon={<Palette size={13} />} label="专属色盘" />
        )}

        {/* 近期照片 */}
        {p.recentPhotos !== null ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <p className="mb-2 flex items-center gap-1 font-round text-[12px] font-semibold opacity-70">
              <Camera size={13} /> 近期照片
            </p>
            {p.recentPhotos.length > 0 ? (
              <div className="grid grid-cols-3 gap-1.5">
                {p.recentPhotos.map((ph) => (
                  <div
                    key={ph.id}
                    className="relative aspect-square overflow-hidden rounded-xl"
                    style={{ background: `linear-gradient(145deg, ${ph.colorHex}, ${getColor(ph.colorId).soft})` }}
                  >
                    {ph.image && (
                      <img src={ph.image} alt={ph.title} className="h-full w-full object-cover" />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-white/60 px-3 py-4 text-center text-[11px] font-medium opacity-60">
                还没有照片，去散散步拍几张吧 🐾
              </p>
            )}
          </motion.div>
        ) : (
          <PrivacyHint icon={<Camera size={13} />} label="近期照片" />
        )}

        {/* 近期心情 */}
        {p.recentMoods !== null ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <p className="mb-2 font-round text-[12px] font-semibold opacity-70">近期心情</p>
            {p.recentMoods.length > 0 ? (
              <div className="flex flex-wrap gap-2 rounded-2xl bg-white/60 px-3 py-3">
                {p.recentMoods.map((m) => (
                  <div key={m.date} className="flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1">
                    <span className="text-base">{MOODS[m.mood]?.emoji ?? '⛅'}</span>
                    <span className="text-[9px] font-medium opacity-60">{m.date.slice(5)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-white/60 px-3 py-3 text-center text-[11px] font-medium opacity-60">
                还没有心情记录
              </p>
            )}
          </motion.div>
        ) : (
          <PrivacyHint icon={<Lock size={13} />} label="近期心情" />
        )}
      </div>
    </Drawer>
  );
}

/** 隐私提示：对方未公开该板块 */
function PrivacyHint({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white/40 px-4 py-3">
      <span className="opacity-40">{icon}</span>
      <p className="text-[11px] font-medium opacity-40">{label} · 未公开</p>
    </div>
  );
}
