import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Gift, Share2, Sparkles } from 'lucide-react';
import { Button, Card, Drawer, Input, Modal, Notification, Tag } from 'animal-island-ui';
import AnimalIcon from '@/components/AnimalIcon';
import AchievementCelebration from '@/components/AchievementCelebration';
import ColorBallView, { type BallColorWeight } from '@/components/ColorBallView';
import type { AchievementDef } from '@contracts/achievements';
import { getColor } from '@/data/colors';
import { getSourceTag } from '@/data/sourceTags';
import { ANIMALS, KIRIN, SWIFT, OUTFITS, animalUnlockNeed, isNewAnimal, type Animal } from '@/data/animals';
import { usePhotos } from '@/hooks/usePhotos';
import { trpc } from '@/providers/trpc';

/* ---------- 类型（与后端 ballDto 对齐） ---------- */
interface BallDto {
  id: number;
  day: string;
  name: string;
  colors: BallColorWeight[];
  dominant: string;
  source: 'walk' | 'gift';
  fromName: string | null;
  lucky: boolean;
  fedAnimalId: string | null;
}

/* ---------- 养成阶段 ---------- */
const STAGE_META = [
  { label: '幼年', emoji: '🐣', next: 5 },
  { label: '成长', emoji: '🌱', next: 12 },
  { label: '伙伴', emoji: '🌟', next: null as number | null },
];

function stageProgress(intimacy: number, stage: number): number {
  if (stage === 0) return Math.min(1, intimacy / 5);
  if (stage === 1) return Math.min(1, (intimacy - 5) / 7);
  return 1;
}

const animalNameOf = (id: string | null) =>
  id === null
    ? ''
    : id === 'kirin'
      ? KIRIN.name
      : id === 'swift'
        ? SWIFT.name
        : ANIMALS.find((a) => a.id === id)?.name ?? id;

/** 小动物 tab：彩团篮 + 动物养成图鉴 + 喂养/赠送 */
export default function AnimalCarePanel() {
  /* ---------- 解锁判定（与图鉴同规则） ---------- */
  const { photos } = usePhotos();
  const colorCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of photos) m.set(p.colorId, (m.get(p.colorId) ?? 0) + 1);
    return m;
  }, [photos]);
  const animalUnlocked = (a: Animal) => (colorCounts.get(a.colorId) ?? 0) >= animalUnlockNeed(a);

  /* ---------- 云端数据 ---------- */
  const utils = trpc.useUtils();
  const statusQuery = trpc.ball.status.useQuery();
  const status = statusQuery.data;
  const care = status?.care ?? {};
  const unfedBalls = (status?.unfedBalls ?? []) as BallDto[];

  const achIdsQuery = trpc.achievement.unlockedIds.useQuery();
  const achIds = new Set(achIdsQuery.data ?? []);
  const kirinUnlocked = achIds.has('animals-all');

  /* 「北京行」：雨燕解锁 + 主题装扮解锁 */
  const beijingQuery = trpc.event.beijingStatus.useQuery();
  const swiftUnlocked = beijingQuery.data?.swiftUnlocked ?? false;
  const doneThemeIds = new Set((beijingQuery.data?.themes ?? []).filter((t) => t.done).map((t) => t.themeId));

  /** 隐藏伙伴的各自解锁判定 */
  const hiddenUnlocked = (a: Animal) => (a.id === 'kirin' ? kirinUnlocked : a.id === 'swift' ? swiftUnlocked : false);
  /** 装扮是否已获得（成就或活动主题） */
  const outfitUnlocked = (o: { achievementId?: string; eventThemeId?: number }) =>
    (o.achievementId && achIds.has(o.achievementId)) || (o.eventThemeId !== undefined && doneThemeIds.has(o.eventThemeId));

  /* ---------- UI 状态 ---------- */
  const [animal, setAnimal] = useState<Animal | null>(null); // 动物详情
  const [ballPickerFor, setBallPickerFor] = useState<Animal | null>(null); // 给某只动物挑彩团
  const [animalPickerFor, setAnimalPickerFor] = useState<BallDto | null>(null); // 给某颗彩团挑动物
  const [albumOpen, setAlbumOpen] = useState(false); // 彩团册
  const [giftBall, setGiftBall] = useState<BallDto | null>(null); // 赠送
  const [shareBall, setShareBall] = useState<BallDto | null>(null); // 分享彩团卡到社区
  const [shareText, setShareText] = useState('');
  const [feedResult, setFeedResult] = useState<{ name: string; gain: number; stageUp: boolean; stage: number } | null>(null);
  const [newAch, setNewAch] = useState<AchievementDef[] | null>(null); // 成就庆祝

  const ballsQuery = trpc.ball.list.useQuery(undefined, { enabled: albumOpen });
  const insightsQuery = trpc.ball.sourceInsights.useQuery(undefined, { enabled: albumOpen });
  const friendsQuery = trpc.friends.overview.useQuery(undefined, { enabled: giftBall !== null });

  /* ---------- 变更 ---------- */
  const invalidate = () => {
    utils.ball.status.invalidate();
    utils.ball.list.invalidate();
  };
  const generateMut = trpc.ball.generate.useMutation({
    onSuccess: (res) => {
      invalidate();
      Notification.success({
        message: res.already ? '今天的彩团已经凝结过啦' : `「${res.ball.name}」凝结成功${res.ball.lucky ? ' ✨ 幸运彩团！' : '！'}`,
        position: 'top',
      });
      if (!res.already && res.newAchievements?.length) setNewAch(res.newAchievements);
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });
  const feedMut = trpc.ball.feed.useMutation({
    onSuccess: (res, vars) => {
      invalidate();
      setBallPickerFor(null);
      setAnimalPickerFor(null);
      setFeedResult({ name: animalNameOf(vars.animalId), gain: res.gain, stageUp: res.stageUp, stage: res.stage });
      if (res.newAchievements?.length) setNewAch(res.newAchievements);
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });
  const giftMut = trpc.ball.gift.useMutation({
    onSuccess: (res) => {
      invalidate();
      setGiftBall(null);
      Notification.success({ message: `彩团已送给 ${res.toName} 💌`, position: 'top' });
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });
  const shareMut = trpc.community.create.useMutation({
    onSuccess: () => {
      utils.community.feed.invalidate();
      setShareBall(null);
      setShareText('');
      Notification.success({ message: '彩团卡已发到社区 🌿', position: 'top' });
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });

  const careOf = (id: string) => care[id] ?? { intimacy: 0, stage: 0 as const };
  const unlockedAnimals = ANIMALS.filter(animalUnlocked);
  const kirinCare = careOf('kirin');

  return (
    <div className="h-[calc(100dvh-210px)] space-y-4 overflow-y-auto px-2 pt-3 no-scrollbar sm:h-[630px]">
      {/* ---------- 彩团篮 ---------- */}
      <Card color="app-teal">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 font-round text-[13px] font-semibold">
            <ColorBallView colors={[{ colorId: 'pink', weight: 0.5 }, { colorId: 'cyan', weight: 0.3 }, { colorId: 'yellow', weight: 0.2 }]} size={18} float={false} />
            彩团篮
          </p>
          <button
            onClick={() => setAlbumOpen(true)}
            className="rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-bold text-[#4a7a6a] active:scale-95"
          >
            彩团册 {status?.ballCount ?? 0} →
          </button>
        </div>

        {/* 幸运色任务 */}
        {status && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-white/60 px-3 py-2">
            <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: getColor(status.lucky.colorId).hex }} />
            <p className="flex-1 text-[10px] font-semibold text-[#4a5a52]">
              今日幸运色「{status.lucky.colorName}」
              {status.lucky.done ? ' · 已达成，今天凝的是幸运彩团 ✨' : ` · 拍满 ${status.lucky.goal} 张凝幸运彩团`}
            </p>
            {!status.lucky.done && (
              <span className="shrink-0 font-round text-[10px] font-bold text-[#4a7a6a]">
                {status.lucky.progress}/{status.lucky.goal}
              </span>
            )}
          </div>
        )}

        {/* 凝结入口 */}
        {status?.canGenerate && (
          <motion.button
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => generateMut.mutate()}
            disabled={generateMut.isPending}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3b3b3e] py-2.5 text-[12px] font-bold text-white active:scale-[0.98]"
          >
            <Sparkles size={14} />
            {generateMut.isPending
              ? '凝结中…'
              : `把今天的 ${status.todayPhotoCount} 张照片凝成彩团（${status.todayColorKinds} 色）`}
          </motion.button>
        )}

        {/* 待喂养的彩团 */}
        {unfedBalls.length > 0 ? (
          <div className="mt-3 flex gap-4 overflow-x-auto px-1 pb-1 no-scrollbar">
            {unfedBalls.map((b, i) => (
              <motion.button
                key={b.id}
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.06 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => setAnimalPickerFor(b)}
                className="flex w-[68px] shrink-0 flex-col items-center"
              >
                <ColorBallView colors={b.colors} size={56} lucky={b.lucky} />
                <p className="mt-1.5 w-full truncate text-center text-[9px] font-semibold text-[#3b3b3e]">{b.name}</p>
                <p className="text-[8px] font-medium text-[#7a8a80]">
                  {b.source === 'gift' ? `来自 ${b.fromName}` : b.day.slice(5)}
                </p>
              </motion.button>
            ))}
          </div>
        ) : (
          !status?.canGenerate && (
            <p className="mt-3 text-center text-[10px] font-medium text-[#6a7a72]">
              彩团篮空空的——今天去散步拍些颜色，傍晚就能凝结彩团啦 🌿
            </p>
          )
        )}
        {unfedBalls.length > 0 && (
          <p className="mt-1 text-center text-[9px] font-medium text-[#7a8a80]">点彩团，喂给同色伙伴亲密值更高哦</p>
        )}
      </Card>

      {/* ---------- 动物养成图鉴 ---------- */}
      <div className="flex items-end justify-between px-1">
        <p className="font-round text-[13px] font-semibold text-[#3b3b3e]">🐾 动物伙伴</p>
        <span className="font-round text-[11px] font-medium text-[#9d9da2]">
          {unlockedAnimals.length} / {ANIMALS.length}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-y-6 px-1">
        {ANIMALS.map((a, i) => {
          const c = getColor(a.colorId);
          const unlocked = animalUnlocked(a);
          const count = colorCounts.get(a.colorId) ?? 0;
          const cs = careOf(a.id);
          const stage = STAGE_META[cs.stage];
          return (
            <motion.button
              key={a.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03, duration: 0.3 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setAnimal(a)}
              className="flex flex-col items-center"
            >
              <span
                className={`relative flex h-16 w-16 items-center justify-center rounded-full ${
                  unlocked ? '' : 'border border-dashed border-[#d6ccb2]'
                } ${unlocked && cs.stage === 2 ? 'ring-2 ring-[#e8c97a] shadow-[0_0_14px_rgba(232,201,122,0.65)]' : ''}`}
                style={unlocked ? { background: c.soft } : undefined}
              >
                {/* 幼年期形象小一号，成长/伙伴期恢复全尺寸 */}
                <AnimalIcon animal={a} size={unlocked && cs.stage === 0 ? 35 : 46} locked={!unlocked} />
                {isNewAnimal(a) && !unlocked && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-[#e8e2ce] px-1.5 py-px text-[8px] font-bold text-[#9d9da2]">
                    新
                  </span>
                )}
                {unlocked && (
                  <span className="absolute -bottom-1 -right-1 rounded-full bg-white/90 px-1 py-px text-[9px] shadow-sm">
                    {stage.emoji}
                  </span>
                )}
              </span>
              <span className={`mt-1.5 text-[10px] font-semibold ${unlocked ? 'text-[#3b3b3e]' : 'text-[#c2bda9]'}`}>
                {c.name}
              </span>
              {unlocked ? (
                <span className="mt-0.5 h-1 w-10 overflow-hidden rounded-full bg-[#ece7d5]">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${Math.round(stageProgress(cs.intimacy, cs.stage) * 100)}%`,
                      background: c.hex,
                    }}
                  />
                </span>
              ) : (
                isNewAnimal(a) && <span className="text-[8px] font-medium text-[#c2bda9]">{count}/10</span>
              )}
            </motion.button>
          );
        })}
      </div>
      <p className="text-center text-[10px] font-medium text-[#b4a88e]">
        喂彩团提升亲密度：🐣 5 点成长 · 🌱 12 点成为伙伴
      </p>

      {/* 传说伙伴：金色小麒麟 */}
      <motion.button
        whileTap={{ scale: 0.98 }}
        onClick={() => kirinUnlocked && setAnimal(KIRIN)}
        className={`relative flex w-full items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 text-left ${
          kirinUnlocked ? 'shadow-book' : ''
        }`}
        style={{
          background: kirinUnlocked ? 'linear-gradient(120deg, #fdf3d8, #f9e3ae, #fdf3d8)' : 'rgba(255,255,255,0.45)',
        }}
      >
        {kirinUnlocked && (
          <motion.span
            className="pointer-events-none absolute inset-0"
            animate={{ x: ['-100%', '100%'] }}
            transition={{ repeat: Infinity, duration: 2.6, ease: 'linear' }}
            style={{ background: 'linear-gradient(100deg, transparent 30%, rgba(255,255,255,0.65) 50%, transparent 70%)' }}
          />
        )}
        <img
          src={KIRIN.img}
          alt={KIRIN.name}
          className={`h-14 w-14 shrink-0 object-contain ${kirinUnlocked ? '' : 'opacity-25 grayscale'}`}
        />
        <div className="min-w-0 flex-1">
          <p className={`font-round text-[12px] font-bold ${kirinUnlocked ? 'text-[#8a6d1f]' : 'text-[#b4a88e]'}`}>
            {kirinUnlocked ? `✨ ${KIRIN.name}` : '？？？'}
          </p>
          <p className={`mt-0.5 text-[9px] font-medium ${kirinUnlocked ? 'text-[#a8894a]' : 'text-[#c2bda9]'}`}>
            {kirinUnlocked
              ? `${STAGE_META[kirinCare.stage].emoji} ${STAGE_META[kirinCare.stage].label}期 · 亲密 ${kirinCare.intimacy}`
              : '集齐全部 20 只伙伴后，传说伙伴将会现身'}
          </p>
        </div>
        {kirinUnlocked && <span className="text-lg">👑</span>}
      </motion.button>

      {/* 北京行限定伙伴：京城小雨燕 */}
      <motion.button
        whileTap={{ scale: 0.98 }}
        onClick={() => swiftUnlocked && setAnimal(SWIFT)}
        className="relative flex w-full items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 text-left"
        style={{
          background: swiftUnlocked
            ? 'linear-gradient(120deg, #f6e3d8, #edd0be, #f6e3d8)'
            : 'rgba(255,255,255,0.45)',
        }}
      >
        <img
          src={SWIFT.img}
          alt={SWIFT.name}
          className={`h-14 w-14 shrink-0 object-contain ${swiftUnlocked ? '' : 'opacity-25 grayscale'}`}
        />
        <div className="min-w-0 flex-1">
          <p className={`font-round text-[12px] font-bold ${swiftUnlocked ? 'text-[#7a3b2e]' : 'text-[#b4a88e]'}`}>
            {swiftUnlocked ? `🏮 ${SWIFT.name}` : '？？？'}
          </p>
          <p className={`mt-0.5 text-[9px] font-medium ${swiftUnlocked ? 'text-[#a86a4a]' : 'text-[#c2bda9]'}`}>
            {swiftUnlocked
              ? `${STAGE_META[careOf('swift').stage].emoji} ${STAGE_META[careOf('swift').stage].label}期 · 亲密 ${careOf('swift').intimacy}`
              : '集齐「北京行」四页诗笺后，它会飞来这里'}
          </p>
        </div>
      </motion.button>

      {/* ---------- 动物详情 ---------- */}
      <Modal
        open={animal !== null}
        title={animal ? animal.name : ''}
        typewriter={false}
        width={300}
        onClose={() => setAnimal(null)}
        footer={
          animal && (animal.hidden ? hiddenUnlocked(animal) : animalUnlocked(animal)) ? (
            <Button type="primary" block onClick={() => { setBallPickerFor(animal); setAnimal(null); }}>
              喂它一颗彩团
            </Button>
          ) : (
            <Button type="primary" block onClick={() => setAnimal(null)}>
              {animal && isNewAnimal(animal) ? '去拍满 10 张对应颜色' : '去收集对应颜色'}
            </Button>
          )
        }
      >
        {animal && (() => {
          const unlocked = animal.hidden ? hiddenUnlocked(animal) : animalUnlocked(animal);
          const cs = careOf(animal.id);
          const stage = STAGE_META[cs.stage];
          return (
            <div className="text-center">
              <motion.span
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                className={`mx-auto flex h-24 w-24 items-center justify-center rounded-full ${
                  unlocked && cs.stage === 2 ? 'ring-2 ring-[#e8c97a] shadow-[0_0_18px_rgba(232,201,122,0.7)]' : ''
                }`}
                style={{ background: animal.hidden ? '#f9e3ae' : getColor(animal.colorId).soft }}
              >
                <AnimalIcon animal={animal} size={unlocked && cs.stage === 0 ? 58 : 76} locked={!unlocked} />
              </motion.span>
              <div className="mt-3 flex items-center justify-center gap-2">
                <Tag color="app-teal" variant="outlined" size="small">
                  {animal.hidden ? '传说' : getColor(animal.colorId).name}
                </Tag>
                <Tag variant={unlocked ? 'solid' : 'dashed'} color="app-yellow" size="small">
                  {unlocked ? `${stage.emoji} ${stage.label}期 · 亲密 ${cs.intimacy}` : '未解锁'}
                </Tag>
              </div>
              {unlocked && stage.next !== null && (
                <div className="mx-auto mt-2 w-40">
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#ece7d5]">
                    <motion.div
                      className="h-full rounded-full bg-[#8ac68a]"
                      animate={{ width: `${Math.round(stageProgress(cs.intimacy, cs.stage) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[9px] font-medium opacity-60">
                    再喂 {stage.next - cs.intimacy} 点亲密进入{STAGE_META[cs.stage + 1].label}期
                  </p>
                </div>
              )}
              {!unlocked && isNewAnimal(animal) && (
                <p className="mt-2 text-[10px] font-semibold text-[#f6b352]">
                  新居民 · {getColor(animal.colorId).name}照片 {colorCounts.get(animal.colorId) ?? 0}/10 张
                </p>
              )}
              {OUTFITS.filter((o) => o.animalId === animal.id && outfitUnlocked(o)).map((o) => (
                <span key={o.name} className="mt-2 inline-block rounded-full bg-[#f4ead2] px-2.5 py-1 text-[10px] font-semibold text-[#8a6d3b]">
                  🎀 已获装扮：{o.name}
                </span>
              ))}
              <p className="mt-3 text-[12px] font-medium leading-relaxed opacity-80">{animal.personality}</p>
            </div>
          );
        })()}
      </Modal>

      {/* ---------- 给动物挑彩团 ---------- */}
      <Modal
        open={ballPickerFor !== null}
        title={ballPickerFor ? `喂 ${ballPickerFor.name} 哪颗彩团？` : ''}
        typewriter={false}
        width={310}
        onClose={() => setBallPickerFor(null)}
      >
        {ballPickerFor && (
          <div className="space-y-2.5">
            {unfedBalls.length === 0 && (
              <p className="py-4 text-center text-[11px] font-medium opacity-60">
                彩团篮空空的，先去散步凝结一颗吧 🌿
              </p>
            )}
            {unfedBalls.map((b) => {
              const sameColor = b.dominant === ballPickerFor.colorId;
              const gain = (sameColor ? 2 : 1) * (b.lucky ? 2 : 1);
              return (
                <button
                  key={b.id}
                  onClick={() => feedMut.mutate({ ballId: b.id, animalId: ballPickerFor.id })}
                  disabled={feedMut.isPending}
                  className="flex w-full items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 text-left active:scale-[0.98]"
                >
                  <ColorBallView colors={b.colors} size={44} lucky={b.lucky} float={false} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-round text-[11px] font-bold text-[#3b3b3e]">{b.name}</p>
                    <p className="text-[9px] font-medium opacity-60">
                      {b.source === 'gift' ? `来自 ${b.fromName} · ` : ''}亲密 +{gain}
                      {sameColor && ' · 同色加成！'}
                    </p>
                  </div>
                  <span className="text-[11px]">🥄</span>
                </button>
              );
            })}
          </div>
        )}
      </Modal>

      {/* ---------- 给彩团挑动物 ---------- */}
      <Modal
        open={animalPickerFor !== null}
        title={animalPickerFor ? `把「${animalPickerFor.name}」喂给谁？` : ''}
        typewriter={false}
        width={310}
        onClose={() => setAnimalPickerFor(null)}
      >
        {animalPickerFor && (
          <div className="grid grid-cols-3 gap-2">
            {unlockedAnimals.map((a) => {
              const sameColor = a.colorId === animalPickerFor.dominant;
              return (
                <button
                  key={a.id}
                  onClick={() => feedMut.mutate({ ballId: animalPickerFor.id, animalId: a.id })}
                  disabled={feedMut.isPending}
                  className={`relative flex flex-col items-center rounded-2xl py-2.5 active:scale-95 ${
                    sameColor ? 'bg-[#f4ead2] ring-1 ring-[#e0cf9e]' : 'bg-white/55'
                  }`}
                >
                  <AnimalIcon animal={a} size={42} />
                  <span className="mt-1 text-[9px] font-semibold text-[#3b3b3e]">{getColor(a.colorId).name}</span>
                  {sameColor && <span className="text-[8px] font-bold text-[#b8860b]">同色 +2</span>}
                </button>
              );
            })}
            {kirinUnlocked && (
              <button
                onClick={() => feedMut.mutate({ ballId: animalPickerFor.id, animalId: 'kirin' })}
                disabled={feedMut.isPending}
                className="flex flex-col items-center rounded-2xl bg-[#f9e3ae]/60 py-2.5 active:scale-95"
              >
                <img src={KIRIN.img} alt={KIRIN.name} className="h-[42px] w-[42px] object-contain" />
                <span className="mt-1 text-[9px] font-semibold text-[#8a6d1f]">传说</span>
              </button>
            )}
            {swiftUnlocked && (
              <button
                onClick={() => feedMut.mutate({ ballId: animalPickerFor.id, animalId: 'swift' })}
                disabled={feedMut.isPending}
                className="flex flex-col items-center rounded-2xl bg-[#edd0be]/60 py-2.5 active:scale-95"
              >
                <img src={SWIFT.img} alt={SWIFT.name} className="h-[42px] w-[42px] object-contain" />
                <span className="mt-1 text-[9px] font-semibold text-[#7a3b2e]">北京行</span>
              </button>
            )}
          </div>
        )}
      </Modal>

      {/* ---------- 喂养结果 ---------- */}
      <Modal
        open={feedResult !== null}
        typewriter={false}
        width={280}
        onClose={() => setFeedResult(null)}
        footer={
          <Button type="primary" block onClick={() => setFeedResult(null)}>
            太棒了！
          </Button>
        }
      >
        {feedResult && (
          <div className="py-2 text-center">
            <motion.p
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 15 }}
              className="text-4xl"
            >
              {feedResult.stageUp ? '🎉' : '💚'}
            </motion.p>
            <p className="mt-3 font-round text-[14px] font-bold text-[#3b3b3e]">
              {feedResult.name} 亲密 +{feedResult.gain}
            </p>
            {feedResult.stageUp ? (
              <p className="mt-1.5 text-[11px] font-semibold text-[#b8860b]">
                进阶啦！现在是{STAGE_META[feedResult.stage].emoji} {STAGE_META[feedResult.stage].label}期
              </p>
            ) : (
              <p className="mt-1.5 text-[10px] font-medium opacity-60">彩团化作雾气，被开心地吸进去了</p>
            )}
          </div>
        )}
      </Modal>

      {/* ---------- 彩团册 ---------- */}
      <Drawer
        open={albumOpen}
        placement="bottom"
        height="72%"
        className="phone-drawer"
        title="彩团册"
        onClose={() => setAlbumOpen(false)}
      >
        <div className="space-y-2.5 overflow-y-auto pb-6 no-scrollbar" style={{ maxHeight: 'calc(100% - 8px)' }}>
          {/* 来源洞察：你的颜色大多来自哪里 */}
          {(insightsQuery.data?.insights.length ?? 0) > 0 && (
            <div className="rounded-2xl bg-[#eef4ec] px-3.5 py-2.5">
              <p className="text-[10px] font-bold text-[#5a7a5f]">来源小发现</p>
              {insightsQuery.data!.insights.map((ins) => {
                const tag = getSourceTag(ins.tagId);
                return (
                  <p key={ins.colorId} className="mt-1 flex items-center gap-1.5 text-[10px] font-medium text-[#5a7a5f]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: getColor(ins.colorId).hex }} />
                    你的{ins.colorName}大多来自{ins.tagName}
                    {tag && <tag.icon size={11} strokeWidth={2.2} />}
                  </p>
                );
              })}
            </div>
          )}
          {(ballsQuery.data ?? []).length === 0 && !ballsQuery.isLoading && (
            <p className="py-10 text-center text-[11px] font-medium opacity-60">
              还没有彩团——每天散步的颜色都会凝结成一颗哦
            </p>
          )}
          {((ballsQuery.data ?? []) as BallDto[]).map((b) => (
            <div key={b.id} className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5">
              <ColorBallView colors={b.colors} size={48} lucky={b.lucky} float={false} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-round text-[11px] font-bold text-[#3b3b3e]">
                  {b.lucky && '✨ '}{b.name}
                </p>
                <p className="text-[9px] font-medium opacity-60">
                  {b.source === 'gift' ? `来自 ${b.fromName} · ` : ''}{b.day}
                  {b.fedAnimalId ? ` · 已喂给 ${animalNameOf(b.fedAnimalId)}` : ' · 待喂养'}
                </p>
                <div className="mt-1 flex gap-1">
                  {b.colors.slice(0, 5).map((c) => (
                    <span key={c.colorId} className="h-2.5 w-2.5 rounded-full ring-1 ring-white" style={{ background: getColor(c.colorId).hex }} />
                  ))}
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-1.5">
                <button
                  onClick={() => { setShareBall(b); setShareText(`我凝的彩团「${b.name}」`); }}
                  className="flex items-center gap-1 rounded-full bg-[#e2ecf7] px-2.5 py-1.5 text-[10px] font-bold text-[#4a6fa5] active:scale-95"
                >
                  <Share2 size={11} />
                  分享
                </button>
                {b.source === 'walk' && (
                  <button
                    onClick={() => setGiftBall(b)}
                    className="flex items-center gap-1 rounded-full bg-[#f4ead2] px-2.5 py-1.5 text-[10px] font-bold text-[#8a6d3b] active:scale-95"
                  >
                    <Gift size={11} />
                    赠送
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Drawer>

      {/* ---------- 赠送给好友 ---------- */}
      <Modal
        open={giftBall !== null}
        title={giftBall ? `把「${giftBall.name}」送给…` : ''}
        typewriter={false}
        width={300}
        onClose={() => setGiftBall(null)}
      >
        <div className="space-y-2">
          {(friendsQuery.data?.friends ?? []).length === 0 && !friendsQuery.isLoading && (
            <p className="py-4 text-center text-[11px] font-medium opacity-60">
              还没有好友——去「好友」页添加一位吧 🐾
            </p>
          )}
          {(friendsQuery.data?.friends ?? []).map((f) => (
            <button
              key={f.id}
              onClick={() => giftBall && giftMut.mutate({ ballId: giftBall.id, toUserId: f.id })}
              disabled={giftMut.isPending}
              className="flex w-full items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 text-left active:scale-[0.98]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[15px]">
                {f.avatar?.startsWith('/') || f.avatar?.startsWith('http') ? (
                  <img src={f.avatar} alt={f.name} className="h-9 w-9 rounded-full object-contain" />
                ) : (
                  f.avatar ?? f.name.slice(0, 1)
                )}
              </span>
              <p className="flex-1 font-round text-[12px] font-semibold">{f.name}</p>
              <span className="text-[10px] font-medium text-[#b4a88e]">送 TA 💌</span>
            </button>
          ))}
          <p className="pt-1 text-center text-[9px] font-medium opacity-50">
            送出的是复刻，你的彩团还会留在彩团册里
          </p>
        </div>
      </Modal>

      {/* ---------- 分享彩团卡到社区 ---------- */}
      <Modal
        open={shareBall !== null}
        title="分享彩团卡"
        typewriter={false}
        width={300}
        onClose={() => setShareBall(null)}
        footer={
          <Button
            type="primary"
            block
            disabled={shareMut.isPending}
            onClick={() => shareBall && shareMut.mutate({ ballId: shareBall.id, colorId: shareBall.dominant, text: shareText.trim() })}
          >
            {shareMut.isPending ? '发布中…' : '发到社区'}
          </Button>
        }
      >
        {shareBall && (
          <div>
            <div className="flex flex-col items-center rounded-2xl bg-white/50 py-4">
              <ColorBallView colors={shareBall.colors} size={88} lucky={shareBall.lucky} />
              <p className="mt-2 font-round text-[12px] font-bold text-[#3b3b3e]">「{shareBall.name}」</p>
              <p className="text-[9px] font-medium opacity-60">{shareBall.day} 凝结</p>
            </div>
            <div className="mt-3">
              <Input
                placeholder="说点什么…"
                value={shareText}
                onChange={(e) => setShareText(e.target.value.slice(0, 120))}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* 成就解锁庆祝 */}
      <AnimatePresence>
        {newAch && <AchievementCelebration items={newAch} onClose={() => setNewAch(null)} />}
      </AnimatePresence>
    </div>
  );
}
