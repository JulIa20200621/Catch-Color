import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Settings, ChevronRight, History, Trash2, UserRound, Camera, UsersRound, ShieldCheck, Database } from 'lucide-react';
import { Card, Title, Drawer, Switch, Button, Input, Notification, Divider } from 'animal-island-ui';
import { COLORS } from '@/data/colors';
import AchievementsSection from '@/components/AchievementsSection';
import TrashCenter from '@/components/TrashCenter';
import MoodHistory from '@/components/MoodHistory';
import { ANIMALS, animalUnlockNeed, type Animal } from '@/data/animals';
import { USER, MOODS } from '@/data/friends';
import { useAuth } from '@/hooks/useAuth';
import { usePhotos } from '@/hooks/usePhotos';
import { trpc } from '@/providers/trpc';

const pad2 = (n: number) => String(n).padStart(2, '0');
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const SHOOT_MODES = [
  { key: 'ask' as const, label: '每次问我' },
  { key: 'single' as const, label: '🎯 一个颜色拍多张' },
  { key: 'multi' as const, label: '🌈 收集不同颜色' },
];

export default function ProfilePage() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<'profile' | 'camera' | 'partner' | 'privacy' | 'data' | null>(null);
  const [calmMode, setCalmMode] = useState(true);
  const [mood, setMood] = useState<number | null>(null);
  const [moodHistoryOpen, setMoodHistoryOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const { user, logout } = useAuth();
  const displayName = user?.name?.trim() || '色彩捕捉者';

  /* 真实统计 */
  const { photos } = usePhotos();
  const unlockedColors = new Set(photos.map((p) => p.colorId));
  /* 每色照片张数（动物解锁判定：基础 12 只 1 张即亮，新 8 只需 10 张） */
  const colorCounts = new Map<string, number>();
  for (const p of photos) colorCounts.set(p.colorId, (colorCounts.get(p.colorId) ?? 0) + 1);
  const animalUnlocked = (a: Animal) => (colorCounts.get(a.colorId) ?? 0) >= animalUnlockNeed(a);

  /* 成就奖励：已解锁成就 id（头像框/装扮/隐藏动物判定） */
  const achIdsQuery = trpc.achievement.unlockedIds.useQuery();
  const achIds = new Set(achIdsQuery.data ?? []);
  const masterFrame = achIds.has('photos-1000');
  const stats = [
    { value: unlockedColors.size, label: '已捕捉颜色种类' },
    { value: photos.length, label: '已拍摄照片' },
    { value: new Set(photos.map((p) => p.date)).size, label: '捕捉天数' },
  ];

  /* 拍摄模式偏好 */
  const utils = trpc.useUtils();
  const setShootMode = trpc.prefs.setShootMode.useMutation({
    onSuccess: () => {
      utils.auth.me.invalidate();
      Notification.success({ message: '拍摄想法已更新 📷', position: 'top' });
    },
  });
  const shootMode = user?.shootMode ?? 'ask';

  /* 伙伴页设置：也在散步的人 / 默认排行榜 */
  const showWalkers = user?.showWalkers ?? true;
  const showInWalkers = user?.showInWalkers ?? true;
  const defaultRanking = user?.defaultRanking ?? 'global';
  const setShowWalkersMut = trpc.prefs.setShowWalkers.useMutation({
    onSuccess: () => utils.auth.me.invalidate(),
  });
  const setShowInWalkersMut = trpc.prefs.setShowInWalkers.useMutation({
    onSuccess: () => utils.auth.me.invalidate(),
  });
  const setDefaultRankingMut = trpc.prefs.setDefaultRanking.useMutation({
    onSuccess: () => utils.auth.me.invalidate(),
  });

  /* 主页可见性设置：控制他人查看我的主页时可见的内容 */
  const profileShowStats = user?.profileShowStats ?? true;
  const profileShowPalette = user?.profileShowPalette ?? true;
  const profileShowPhotos = user?.profileShowPhotos ?? true;
  const profileShowMood = user?.profileShowMood ?? false;
  const setProfilePrivacyMut = trpc.prefs.setProfilePrivacy.useMutation({
    onSuccess: () => utils.auth.me.invalidate(),
  });
  const togglePrivacy = (field: 'profileShowStats' | 'profileShowPalette' | 'profileShowPhotos' | 'profileShowMood', show: boolean) => {
    setProfilePrivacyMut.mutate({ field, show });
  };

  /* 编辑资料（头像 + 昵称） */
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const updateProfile = trpc.prefs.updateProfile.useMutation({
    onSuccess: () => {
      utils.auth.me.invalidate();
      setEditOpen(false);
      Notification.success({ message: '资料已更新 ✨', position: 'top' });
    },
  });
  const openEdit = () => {
    setEditName(user?.name ?? '');
    setEditAvatar(user?.avatar ?? '/animals/fox.png');
    setEditOpen(true);
  };
  const saveProfile = () => {
    if (!editName.trim()) {
      Notification.warning({ message: '昵称不能为空哦', position: 'top' });
      return;
    }
    updateProfile.mutate({ name: editName.trim(), avatar: editAvatar });
  };

  /* 心情打卡：从云端加载今天的心情，选择后持久化 */
  const todayEntryQuery = trpc.diaries.getByDate.useQuery({ date: todayStr() });
  const setMoodMut = trpc.diaries.setMood.useMutation({
    onSuccess: () => {
      utils.diaries.getByDate.invalidate({ date: todayStr() });
      utils.diaries.listAll.invalidate();
    },
  });
  useEffect(() => {
    if (todayEntryQuery.isLoading) return;
    setMood(todayEntryQuery.data ? todayEntryQuery.data.mood : null);
  }, [todayEntryQuery.data, todayEntryQuery.isLoading]);

  const pickMood = (i: number) => {
    setMood(i);
    setMoodMut.mutate({ date: todayStr(), mood: i });
    Notification.success({ message: MOODS[i].desc, position: 'top' });
  };

  return (
    <div className="h-full overflow-y-auto px-5 pb-24 pt-2 no-scrollbar">
      {/* 设置入口 */}
      <div className="flex justify-end">
        <motion.button
          whileTap={{ scale: 0.85, rotate: 40 }}
          onClick={() => { setSettingsSection(null); setSettingsOpen(true); }}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#b4a88e]"
        >
          <Settings size={19} strokeWidth={1.5} />
        </motion.button>
      </div>

      {/* 用户 */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="mt-2 flex flex-col items-center">
        <span
          className={`flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-[#B2CCE2] ${
            masterFrame ? 'p-[3px]' : ''
          }`}
          style={
            masterFrame
              ? { background: 'conic-gradient(#e06c5b, #f2a65a, #f6d365, #7fb069, #5b8ec4, #8e7cc3, #e06c5b)' }
              : undefined
          }
          title={masterFrame ? '大师色盘头像框' : undefined}
        >
          <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#B2CCE2]">
            {user?.avatar ? (
              <img src={user.avatar} alt={displayName} className="h-full w-full object-cover" />
            ) : (
              <span className="text-3xl font-semibold text-[#3b3b3e]">{displayName.slice(0, 1)}</span>
            )}
          </span>
        </span>
        <p className="mt-4 text-lg font-semibold text-[#3b3b3e]">{displayName}</p>
        <p className="mt-1 text-[11px] font-medium tracking-wide text-[#9d9da2]">{USER.level}</p>
      </motion.div>

      {/* 数据 */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.4 }} className="mt-8">
        <Card>
          <div className="grid grid-cols-3 py-1">
            {stats.map((s, i) => (
              <div key={s.label} className={`text-center ${i > 0 ? 'border-l border-black/10' : ''}`}>
                <p className="font-round text-2xl font-semibold">{s.value}</p>
                <p className="mt-1.5 text-[10px] font-medium opacity-70">{s.label}</p>
              </div>
            ))}
          </div>
        </Card>
      </motion.div>

      {/* 心情打卡（压力改善模式开启时显示） */}
      <AnimatePresence>
        {calmMode && (
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="mt-8">
            <Card color="app-blue">
              <div className="flex items-center justify-between">
                <p className="font-round text-[13px] font-semibold">今天散步后，心情怎么样？</p>
                <button
                  onClick={() => setMoodHistoryOpen(true)}
                  className="flex items-center gap-1 font-round text-[10px] font-semibold text-[#2d6f9f]"
                >
                  <History size={11} /> 心情晴雨表
                </button>
              </div>
              <div className="mt-3 flex justify-between">
                {MOODS.map((m, i) => (
                  <motion.button
                    key={m.label}
                    whileTap={{ scale: 0.85 }}
                    onClick={() => pickMood(i)}
                    className={`flex flex-col items-center gap-1 rounded-2xl px-1.5 py-1 transition-colors ${
                      mood === i ? 'bg-white/80 shadow-sm' : ''
                    }`}
                  >
                    <span className="text-2xl">{m.emoji}</span>
                    <span className={`text-[9px] font-medium ${mood === i ? 'font-semibold' : 'opacity-70'}`}>{m.label}</span>
                  </motion.button>
                ))}
              </div>
              {mood !== null && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 rounded-xl bg-white/60 px-3 py-2 text-center text-[11px] font-medium">
                  {MOODS[mood].desc} 🌷
                </motion.p>
              )}
            </Card>
          </motion.section>
        )}
      </AnimatePresence>

      {/* 专属色盘（12 色） */}
      <section className="mt-10">
        <Title size="small" color="app-teal">我的专属色盘</Title>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mt-4">
          <Card>
            <div className="grid grid-cols-6 gap-x-2 gap-y-3 py-1">
              {COLORS.map((c, i) => {
                const unlocked = unlockedColors.has(c.id);
                return (
                  <motion.div
                    key={c.id}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.2 + i * 0.03, type: 'spring', stiffness: 320, damping: 18 }}
                    className="flex flex-col items-center gap-1"
                  >
                    <span
                      className={`relative h-9 w-9 rounded-full border border-black/[0.05] ${unlocked ? '' : 'grayscale'}`}
                      style={{
                        background: `linear-gradient(145deg, ${c.hex}, ${c.soft})`,
                        opacity: unlocked ? 1 : 0.3,
                      }}
                    >
                      {!unlocked && (
                        <span className="absolute inset-0 flex items-center justify-center text-[10px]">🔒</span>
                      )}
                    </span>
                    <span className={`text-[8px] font-medium ${unlocked ? 'opacity-80' : 'opacity-40'}`}>
                      {c.name.slice(0, 2)}
                    </span>
                  </motion.div>
                );
              })}
            </div>
            <p className="mt-2 text-center text-[9px] font-medium opacity-50">
              已解锁 {unlockedColors.size} / 12 色 · 去捕捉更多颜色点亮色盘吧
            </p>
          </Card>
        </motion.div>
      </section>

      {/* 成就徽章墙 */}
      <AchievementsSection />

      {/* 设置抽屉 */}
      <Drawer
        open={settingsOpen}
        placement="bottom"
        height="75%"
        className="phone-drawer"
        title={settingsSection === null ? '设置' : ({ profile: '个人资料', camera: '拍摄与心情', partner: '伙伴与榜单', privacy: '主页隐私', data: '数据与账号' }[settingsSection])}
        onClose={() => settingsSection ? setSettingsSection(null) : setSettingsOpen(false)}
      >
        <div className="space-y-5 pb-8">
          {settingsSection === null && (
            <div className="space-y-2">
              {[
                { key: 'profile' as const, label: '个人资料', desc: '头像、昵称与账号信息', Icon: UserRound },
                { key: 'camera' as const, label: '拍摄与心情', desc: '拍摄想法与心情打卡', Icon: Camera },
                { key: 'partner' as const, label: '伙伴与榜单', desc: '散步状态与默认榜单', Icon: UsersRound },
                { key: 'privacy' as const, label: '主页隐私', desc: '管理他人可见的主页内容', Icon: ShieldCheck },
                { key: 'data' as const, label: '数据与账号', desc: '回收站、通知、退出登录', Icon: Database },
              ].map(({ key, label, desc, Icon }) => (
                <button key={key} onClick={() => setSettingsSection(key)} className="flex w-full items-center gap-3 rounded-2xl bg-white/60 px-4 py-3.5 text-left">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f1eee5] text-[#7c81d8]"><Icon size={18} /></span>
                  <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold text-[#3b3b3e]">{label}</span><span className="mt-0.5 block text-[10px] font-medium text-[#9d9da2]">{desc}</span></span>
                  <ChevronRight size={16} className="shrink-0 text-[#9d9da2]" />
                </button>
              ))}
            </div>
          )}
          {/* 编辑资料 */}
          <div className={settingsSection === 'profile' ? '' : 'hidden'}>
            <p className="font-round text-[12px] font-semibold opacity-70">我的资料</p>
            {!editOpen ? (
              <button
                onClick={openEdit}
                className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-white/60 px-4 py-3"
              >
                <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-[#B2CCE2]">
                  {user?.avatar ? (
                    <img src={user.avatar} alt={displayName} className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-lg font-semibold text-[#3b3b3e]">{displayName.slice(0, 1)}</span>
                  )}
                </span>
                <span className="flex-1 text-left text-[12px] font-semibold">{displayName}</span>
                <span className="text-[11px] font-medium text-[#9d9da2]">修改头像和昵称 →</span>
              </button>
            ) : (
              <div className="mt-2 rounded-2xl bg-white/60 p-4">
                <p className="text-[11px] font-semibold opacity-70">选一个头像（仅已解锁的伙伴）</p>
                <div className="mt-2 grid grid-cols-6 gap-2">
                  {ANIMALS.map((a) =>
                    a.img ? (
                      <button
                        key={a.id}
                        onClick={() => animalUnlocked(a) && setEditAvatar(a.img!)}
                        disabled={!animalUnlocked(a)}
                        className={`overflow-hidden rounded-full transition-transform ${
                          editAvatar === a.img ? 'scale-95 ring-2 ring-[#7c81d8]' : ''
                        } ${animalUnlocked(a) ? '' : 'opacity-30 grayscale'}`}
                      >
                        <img src={a.img} alt={a.name} className="h-11 w-11 object-contain" />
                      </button>
                    ) : null,
                  )}
                </div>
                <p className="mt-4 text-[11px] font-semibold opacity-70">昵称</p>
                <div className="mt-2">
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value.slice(0, 16))}
                    placeholder="给自己起个好听的名字"
                  />
                </div>
                <div className="mt-4 flex gap-2">
                  <Button block onClick={() => setEditOpen(false)}>取消</Button>
                  <Button type="primary" block onClick={saveProfile} disabled={updateProfile.isPending}>
                    {updateProfile.isPending ? '保存中…' : '保存'}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* 账号信息 */}
          <div className={settingsSection === 'profile' ? '' : 'hidden'}>
            <p className="font-round text-[12px] font-semibold opacity-70">账号信息</p>
            <div className="mt-2 divide-y divide-black/5 rounded-2xl bg-white/60 px-4">
              <div className="flex items-center justify-between py-3">
                <span className="text-[12px] font-medium">手机号</span>
                <span className="font-round text-[12px] font-semibold">{USER.phone}</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[12px] font-medium">微信</span>
                <span className="font-round text-[12px] font-semibold text-[#4a7a4a]">{USER.wechat} ✓</span>
              </div>
            </div>
          </div>

          {/* 数据管理：回收站 */}
          <div className={settingsSection === 'data' ? '' : 'hidden'}>
            <p className="font-round text-[12px] font-semibold opacity-70">数据管理</p>
            <button
              onClick={() => {
                setSettingsOpen(false);
                setTrashOpen(true);
              }}
              className="mt-2 flex w-full items-center justify-between rounded-2xl bg-white/60 px-4 py-3"
            >
              <span className="flex items-center gap-2 text-[12px] font-medium">
                <Trash2 size={13} className="text-[#9d9da2]" />
                回收站
              </span>
              <span className="flex items-center gap-1 text-[10px] font-medium text-[#9d9da2]">
                7 天内可恢复 <ChevronRight size={12} className="opacity-40" />
              </span>
            </button>
          </div>

          <div className={settingsSection === 'camera' ? '' : 'hidden'}>
            <Divider />

          {/* 压力改善模式 */}
          <div className="mt-5 flex items-center justify-between">
            <div>
              <p className="text-[12px] font-semibold">压力改善模式</p>
              <p className="mt-0.5 text-[10px] font-medium opacity-60">开启后，每天散步结束都会问问你的心情</p>
            </div>
            <Switch checked={calmMode} onChange={(v) => setCalmMode(v)} />
          </div>

          {/* 拍摄想法（模式偏好） */}
          <div>
            <p className="text-[12px] font-semibold">拍摄想法</p>
            <p className="mt-0.5 text-[10px] font-medium opacity-60">打开相机时想怎么拍？</p>
            <div className="mt-2 space-y-2">
              {SHOOT_MODES.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setShootMode.mutate({ mode: m.key })}
                  className={`flex w-full items-center justify-between rounded-2xl px-4 py-2.5 text-[12px] font-medium transition-colors ${
                    shootMode === m.key
                      ? 'bg-[#3b3b3e] text-white'
                      : 'bg-white/60 text-[#3b3b3e]'
                  }`}
                >
                  {m.label}
                  {shootMode === m.key && <span>✓</span>}
                </button>
              ))}
            </div>
          </div>

          </div>

          {/* 伙伴页设置 */}
          <div className={settingsSection === 'partner' ? '' : 'hidden'}>
            <p className="font-round text-[12px] font-semibold opacity-70">伙伴页</p>
            <div className="mt-2 space-y-3 rounded-2xl bg-white/60 px-4 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[12px] font-medium">显示「也在散步的人」</p>
                  <p className="mt-0.5 text-[10px] font-medium opacity-60">关闭后伙伴页不再展示该板块</p>
                </div>
                <Switch
                  checked={showWalkers}
                  onChange={(v) => setShowWalkersMut.mutate({ show: v })}
                />
              </div>
              <div className="flex items-center justify-between border-t border-black/5 pt-3">
                <div>
                  <p className="text-[12px] font-medium">出现在别人的「也在散步的人」</p>
                  <p className="mt-0.5 text-[10px] font-medium opacity-60">关闭后其他人看不到你的散步状态</p>
                </div>
                <Switch
                  checked={showInWalkers}
                  onChange={(v) => setShowInWalkersMut.mutate({ show: v })}
                />
              </div>
              <div className="border-t border-black/5 pt-3">
                <p className="text-[12px] font-medium">默认排行榜</p>
                <p className="mt-0.5 text-[10px] font-medium opacity-60">打开伙伴页时先看哪个榜</p>
                <div className="mt-2 flex gap-2">
                  {([['global', '全服榜'], ['friends', '好友榜']] as const).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setDefaultRankingMut.mutate({ type: key })}
                      className={`flex-1 rounded-xl px-3 py-2 text-[11px] font-semibold transition-colors ${
                        defaultRanking === key
                          ? 'bg-[#3b3b3e] text-white'
                          : 'bg-white/80 text-[#3b3b3e]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 主页可见性设置 */}
          <div className={settingsSection === 'privacy' ? '' : 'hidden'}>
            <p className="font-round text-[12px] font-semibold opacity-70">主页可见性</p>
            <p className="mt-0.5 text-[10px] font-medium opacity-50">别人查看你的主页时，可以看到哪些内容</p>
            <div className="mt-2 divide-y divide-black/5 rounded-2xl bg-white/60 px-4">
              {([
                { field: 'profileShowStats' as const, label: '散步数据', desc: '今日色 / 累计色 / 照片数 / 连续天数', checked: profileShowStats },
                { field: 'profileShowPalette' as const, label: '专属色盘', desc: '已解锁的颜色种类', checked: profileShowPalette },
                { field: 'profileShowPhotos' as const, label: '近期照片', desc: '最近 9 张色彩照片', checked: profileShowPhotos },
                { field: 'profileShowMood' as const, label: '近期心情', desc: '最近 7 天的心情记录', checked: profileShowMood },
              ]).map((item) => (
                <div key={item.field} className="flex items-center justify-between py-3">
                  <div className="min-w-0 flex-1 pr-3">
                    <p className="text-[12px] font-medium">{item.label}</p>
                    <p className="mt-0.5 text-[10px] font-medium opacity-60">{item.desc}</p>
                  </div>
                  <Switch
                    checked={item.checked}
                    onChange={(v) => togglePrivacy(item.field, v)}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 其他 */}
          <div className={`divide-y divide-black/5 rounded-2xl bg-white/60 px-4 ${settingsSection === 'data' ? '' : 'hidden'}`}>
            {['消息通知', '隐私', '关于 Color Catch', '退出登录'].map((item) => (
              <button
                key={item}
                className={`flex w-full items-center justify-between py-3 text-[12px] font-medium ${item === '退出登录' ? 'text-[#d65f5f]' : ''}`}
                onClick={() =>
                  item === '退出登录'
                    ? setLogoutConfirmOpen(true)
                    : Notification.info({ message: `「${item}」原型中暂未开放`, position: 'top' })
                }
              >
                {item}
                <ChevronRight size={14} className="opacity-40" />
              </button>
            ))}
          </div>

          <p className={`text-center text-[10px] font-medium text-[#b4a88e] ${settingsSection === 'data' ? '' : 'hidden'}`}>Color Catch · 原型 v0.4</p>
        </div>
      </Drawer>

      {createPortal(
        <AnimatePresence>
          {logoutConfirmOpen && (
            <motion.div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/35 px-7"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLogoutConfirmOpen(false)}
            >
              <motion.div
                className="w-full max-w-[300px] rounded-3xl bg-[#fcfbf5] p-6 text-center shadow-2xl"
                initial={{ scale: 0.94, y: 12 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.94, y: 12 }}
                onClick={(event) => event.stopPropagation()}
              >
                <h3 className="font-round text-[17px] font-semibold text-[#3b3b3e]">确认退出登录？</h3>
                <p className="mt-2 text-[12px] leading-5 text-[#85858b]">退出后将回到登录页面。你的照片、色盘和散步记录会保留在账号中。</p>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <Button block onClick={() => setLogoutConfirmOpen(false)}>取消</Button>
                  <Button
                    block
                    className="bg-[#d65f5f] text-white hover:bg-[#c85252]"
                    onClick={async () => {
                      setLogoutConfirmOpen(false);
                      try {
                        await logout();
                      } catch {
                        Notification.error({ message: '退出失败，请检查网络后重试', position: 'top' });
                      }
                    }}
                  >
                    退出登录
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* 回收站（恢复中心） */}
      <TrashCenter open={trashOpen} onClose={() => setTrashOpen(false)} />

      {/* 心情轨迹（历史） */}
      <MoodHistory open={moodHistoryOpen} onClose={() => setMoodHistoryOpen(false)} />
    </div>
  );
}
