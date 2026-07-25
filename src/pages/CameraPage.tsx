import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Zap, SwitchCamera, Check, RotateCcw, RefreshCw, Landmark } from 'lucide-react';
import { Button, Notification } from 'animal-island-ui';
import PhotoArt from '@/components/PhotoArt';
import { TARGET_COLORS, COLORS, getColor } from '@/data/colors';
import { SOURCE_TAGS } from '@/data/sourceTags';
import { BEIJING_THEMES, inBeijing, matchThemeColors } from '@contracts/beijing';
import { trpc } from '@/providers/trpc';
import { useCamera } from '@/hooks/useCamera';
import { useWalkTrack } from '@/hooks/useWalkTrack';
import { useAuth } from '@/hooks/useAuth';
import { captureVideoFrame } from '@/lib/colorMatch';
import { reverseGeocode } from '@/lib/geo';
import AchievementCelebration from '@/components/AchievementCelebration';
import type { AchievementDef } from '@contracts/achievements';

/** 数码变焦档位：预览缩放与拍照裁切保持一致 */
const ZOOMS = [
  { label: '1x', scale: 1 },
  { label: '1.5x', scale: 1.5 },
  { label: '2x', scale: 2 },
];
type ShootMode = 'single' | 'multi';

const TITLE_POOL = ['散步时遇到的', '路边捡到的', '今天抓住的', '转角撞见的'];

export default function CameraPage() {
  const [mode, setMode] = useState<ShootMode | null>(null); // 开拍前询问
  const [targetIdx, setTargetIdx] = useState(0);
  const [shotCount, setShotCount] = useState(0); // 单色模式：已拍张数
  const [collected, setCollected] = useState<string[]>([]); // 多色模式：已收集颜色
  const [flash, setFlash] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [captured, setCaptured] = useState<string | null>(null); // 识别到的颜色 id
  const [pendingImage, setPendingImage] = useState<string | null>(null); // 实拍帧
  const [pendingRgb, setPendingRgb] = useState<[number, number, number] | null>(null);
  const [pendingSky, setPendingSky] = useState(false); // 实拍帧是否纯色天空
  const [pendingTag, setPendingTag] = useState<string | null>(null); // 颜色来源标签（可选）
  const [pendingBeijingObject, setPendingBeijingObject] = useState<string | null>(null); // 北京行主题物标记
  const [newAch, setNewAch] = useState<AchievementDef[] | null>(null); // 新解锁成就（庆祝弹窗）

  const color = TARGET_COLORS[targetIdx];
  const capturedColor = captured ? COLORS.find((c) => c.id === captured)! : null;

  const cam = useCamera();
  const { position, granted: gpsGranted } = useWalkTrack(mode !== null);

  /* 拍摄模式偏好：记住一次选择，之后不再询问（可在「我的 → 设置」修改） */
  const { user } = useAuth();
  const utilsPrefs = trpc.useUtils();
  const setShootModePref = trpc.prefs.setShootMode.useMutation({
    onSuccess: () => utilsPrefs.auth.me.invalidate(),
  });
  useEffect(() => {
    if (user?.shootMode && user.shootMode !== 'ask') {
      setMode(user.shootMode as ShootMode);
    }
  }, [user?.shootMode]);
  const chooseMode = (m: ShootMode) => {
    setMode(m);
    setShootModePref.mutate({ mode: m });
  };

  const utils = trpc.useUtils();
  /* 「色彩大师」成就奖励：金色相机皮肤 */
  const achIdsQuery = trpc.achievement.unlockedIds.useQuery();
  const goldSkin = (achIdsQuery.data ?? []).includes('photos-50');
  /* 彩团：今日幸运色任务 + 可凝结提示 */
  const ballStatusQuery = trpc.ball.status.useQuery();
  const ballStatus = ballStatusQuery.data;
  const generateBall = trpc.ball.generate.useMutation({
    onSuccess: (res) => {
      utils.ball.status.invalidate();
      if (!res.already) {
        Notification.success({
          message: `「${res.ball.name}」凝结成功${res.ball.lucky ? ' ✨ 幸运彩团！' : ''}，去「伙伴 · 小动物」喂它吧`,
          position: 'top',
        });
        if (res.newAchievements?.length) setNewAch(res.newAchievements);
      }
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });
  /* 乐观更新：照片先在本地相册显示，后台上传；成功/失败处理在 keep() 里 */
  const createPhoto = trpc.photos.create.useMutation();

  const shoot = () => {
    // 真相机可用：抓帧（带数码变焦）+ 中心区域真实取色
    if (cam.ready && cam.videoRef.current) {
      const frame = captureVideoFrame(cam.videoRef.current, ZOOMS[zoom].scale);
      if (frame) {
        setCaptured(frame.colorId);
        setPendingImage(frame.image);
        setPendingRgb(frame.rgb);
        setPendingSky(frame.skyLike);
        setPendingTag(frame.skyLike ? 'sky' : null); // 识别到天空：预选「天空」标签
        return;
      }
    }
    // 练习模式（无相机权限）：Mock 识别
    const recognized =
      mode === 'single'
        ? color.id
        : COLORS[Math.floor(Math.random() * COLORS.length)].id;
    setCaptured(recognized);
    setPendingImage(null);
    setPendingRgb(null);
    setPendingSky(false);
    setPendingTag(null);
  };

  const keep = async () => {
    if (!capturedColor) return;
    // 快照本次要保存的字段：setCaptured(null) 后弹窗关闭、capturedColor 变 null，
    // 后续上传参数必须从快照取，保证值稳定。
    const snap = {
      colorId: capturedColor.id,
      colorName: capturedColor.name,
      colorHex: capturedColor.hex,
      image: pendingImage ?? undefined,
      isSky: pendingSky,
      sourceTag: pendingTag ?? undefined,
      beijingObject: pendingBeijingObject ?? undefined,
    };
    if (mode === 'single') {
      setShotCount((n) => n + 1);
    } else {
      setCollected((list) => (list.includes(snap.colorId) ? list : [...list, snap.colorId]));
      // 多色模式：收藏后自动换下一目标色
      setTargetIdx((i) => (i + 1) % TARGET_COLORS.length);
    }

    // —— 乐观更新：先把临时照片塞进相册列表，用户零等待看到，不会以为「没保存上」——
    // 负数 id 避免与后端真实 id 冲突；上传在后台进行，成功后用真实数据替换。
    const tempId = -Date.now();
    const now = new Date();
    const title = `${TITLE_POOL[Math.floor(Math.random() * TITLE_POOL.length)]}${snap.colorName}`;
    const seed = Math.floor(Math.random() * 900) + 100;
    const tempRow = {
      id: tempId,
      userId: user?.id ?? 0,
      colorId: snap.colorId,
      colorName: snap.colorName,
      colorHex: snap.colorHex,
      title,
      location: '定位中…',
      seed,
      image: snap.image ?? null,
      lat: position?.lat ?? null,
      lng: position?.lng ?? null,
      isSky: snap.isSky ? 1 : 0,
      sourceTag: snap.sourceTag ?? null,
      beijingObject: snap.beijingObject ?? null,
      takenAt: now,
      createdAt: now,
    };
    await utils.photos.list.cancel();
    utils.photos.list.setData(undefined, (old) => [tempRow, ...(old ?? [])]);

    // 关闭弹窗 + 清空 pending（临时照片已在列表，无需保留弹窗状态）
    setCaptured(null);
    setPendingImage(null);
    setPendingRgb(null);
    setPendingSky(false);
    setPendingTag(null);
    setPendingBeijingObject(null);

    // 后台逆地理编码（限 2.5s，不阻塞 UI；之前两个源各 6s 最坏等 12s）
    let location = '未记录位置';
    if (position) {
      try {
        const real = await Promise.race([
          reverseGeocode(position.lat, position.lng),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
        ]);
        if (real) location = real;
      } catch {
        /* 逆地理失败不影响保存 */
      }
    }

    // 后台上传：成功 → 用真实数据替换临时照片；失败 → 移除临时照片 + 提示
    try {
      const res = await createPhoto.mutateAsync({
        colorId: snap.colorId,
        colorName: snap.colorName,
        colorHex: snap.colorHex,
        title,
        location,
        seed,
        image: snap.image,
        lat: position?.lat,
        lng: position?.lng,
        isSky: snap.isSky,
        sourceTag: snap.sourceTag,
        beijingObject: snap.beijingObject,
      });
      // 上传成功：用真实 row 替换临时照片（id/坐标/location 都更新为最终值）
      const { newAchievements: _na, beijing: _bj, ...realRow } = res;
      utils.photos.list.setData(undefined, (old) => {
        const without = (old ?? []).filter((r) => r.id !== tempId);
        return [realRow, ...without];
      });
      utils.achievement.list.invalidate();
      utils.ball.status.invalidate();
      utils.event.beijingStatus.invalidate();
      // 「北京行」收集反馈
      const bj = res.beijing;
      if (bj) {
        if (bj.newColors.length > 0) {
          Notification.success({
            message: `收进诗集：${bj.newColors.map((c) => `「${c.colorName}」`).join('')}`,
            description: bj.themeDone.length > 0 ? `主题「${bj.themeDone[0].themeTitle}」集齐啦！` : undefined,
            position: 'top',
          });
        }
        for (const o of bj.newObjects) {
          Notification.success({ message: `收集到风物「${o.objectName}」${o.sticker}，贴纸已解锁`, position: 'top' });
        }
        /* 徽章解锁走庆祝弹窗（与成就合并） */
        if (bj.newBadges.length > 0) {
          setNewAch([
            ...(res.newAchievements ?? []),
            ...bj.newBadges.map((b) => ({
              id: b.id, name: b.name, desc: b.desc, icon: b.icon,
              tier: 'rare' as const, group: 'hidden' as const, goal: 1,
            })),
          ]);
          return; // 徽章庆祝弹窗已作保存确认，不再弹通用通知
        }
      }
      if (res.newAchievements?.length) setNewAch(res.newAchievements);
      Notification.success({
        message: '已收藏到色彩日记',
        description: `${res.colorName} ${res.colorHex}`,
        position: 'top',
      });
    } catch (err: unknown) {
      // 上传失败：移除临时照片（只移除这一条，不影响其他变更），提示重试
      utils.photos.list.setData(undefined, (old) => (old ?? []).filter((r) => r.id !== tempId));
      const msg = err instanceof Error ? err.message : '';
      Notification.error({
        message: '保存失败',
        description: msg || '照片未能保存，请重试一次',
        position: 'top',
      });
    }
  };

  const counterText =
    mode === 'single' ? `已拍：${shotCount} 张` : `已收集：${collected.length} 色`;

  return (
    <div className="flex h-full flex-col pb-24 pt-2">
      {/* 顶部：今日颜色 + 计数 */}
      <div className="flex items-center justify-between px-5">
        <div className="flex items-center gap-2">
          <span className="h-4 w-4 rounded-full border border-black/5" style={{ background: color.hex }} />
          <span className="font-round text-[13px] font-semibold text-[#3b3b3e]">
            今天的颜色：{mode === 'single' ? color.name : '任意'}
          </span>
          <button
            onClick={() => setTargetIdx((i) => (i + 1) % TARGET_COLORS.length)}
            className="flex items-center gap-0.5 font-round text-[12px] font-medium text-[#7c81d8]"
          >
            <RefreshCw size={11} />
            换一色
          </button>
        </div>
        <span className="font-round text-[12px] font-semibold text-[#9d9da2]">{counterText}</span>
      </div>

      {/* 彩团：幸运色任务 / 可凝结提示 */}
      {ballStatus && (
        <div className="mt-1.5 px-5">
          {ballStatus.canGenerate ? (
            <motion.button
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => generateBall.mutate()}
              disabled={generateBall.isPending}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#3b3b3e] py-1.5 text-[10px] font-bold text-white"
            >
              {generateBall.isPending ? '凝结中…' : `今天的颜色够凝一颗彩团啦（${ballStatus.todayPhotoCount} 张 · ${ballStatus.todayColorKinds} 色）`}
            </motion.button>
          ) : !ballStatus.todayBall && !ballStatus.lucky.done ? (
            <div className="flex items-center justify-center gap-1.5 rounded-full bg-white/50 py-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: getColor(ballStatus.lucky.colorId).hex }} />
              <span className="text-[9px] font-semibold text-[#6b6b70]">
                今日幸运色「{ballStatus.lucky.colorName}」{ballStatus.lucky.progress}/{ballStatus.lucky.goal} · 达成可凝幸运彩团
              </span>
            </div>
          ) : null}
        </div>
      )}

      {/* 取景器：容器固定为相机 3:4 原生比例，完整画幅显示时不再产生上下留白 */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="relative mt-3 aspect-[3/4] w-full shrink-0 overflow-hidden"
        style={{ background: `linear-gradient(170deg, #f4f4f2 0%, ${color.soft} 160%)` }}
      >
        {/* 真实相机画面（前置镜头做镜像） */}
        <video
          ref={cam.videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-500 ${
            cam.ready ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            transform: `${cam.facing === 'user' ? 'scaleX(-1) ' : ''}scale(${ZOOMS[zoom].scale})`,
            transition: 'transform 0.25s ease',
          }}
        />

        {/* 练习模式提示 */}
        {cam.error && (
          <div className="absolute left-1/2 top-14 z-10 -translate-x-1/2 rounded-full bg-[#3b3b3e]/70 px-3.5 py-1.5 backdrop-blur-sm">
            <p className="text-[10px] font-medium text-white/90">{cam.error} 🎨</p>
          </div>
        )}

        {/* GPS 状态 */}
        <div className="absolute right-4 top-14 z-10 flex items-center gap-1 rounded-full bg-[#3b3b3e]/50 px-2.5 py-1 backdrop-blur-sm">
          <span className={`h-1.5 w-1.5 rounded-full ${gpsGranted ? 'bg-[#9fd8a8]' : 'bg-white/40'}`} />
          <span className="text-[9px] font-medium text-white/85">{gpsGranted ? '足迹记录中' : 'GPS 未开启'}</span>
        </div>

        {/* 虚线网格 */}
        <div className="absolute inset-0">
          <div className="absolute left-1/3 top-0 h-full w-px border-l border-dashed border-[#dcdcd9]" />
          <div className="absolute left-2/3 top-0 h-full w-px border-l border-dashed border-[#dcdcd9]" />
          <div className="absolute top-1/3 left-0 w-full border-t border-dashed border-[#dcdcd9]" />
          <div className="absolute top-2/3 left-0 w-full border-t border-dashed border-[#dcdcd9]" />
        </div>

        {/* 金色相机皮肤（成就奖励） */}
        {goldSkin && (
          <>
            <div
              className="pointer-events-none absolute inset-0 z-10"
              style={{ border: '3px solid #e8c97a', boxShadow: 'inset 0 0 28px rgba(232,201,122,0.4)' }}
            />
            <span className="absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-full bg-[#e8c97a]/85 px-2.5 py-0.5 text-[9px] font-bold text-[#6b5210]">
              ✨ 色彩大师限定皮肤
            </span>
          </>
        )}

        {/* 顶部参数 */}
        <div className="absolute left-0 right-0 top-0 flex items-center justify-between px-5 pt-4">
          <span className="font-round text-[13px] font-medium tracking-wide text-[#3b3b3e]/70">
            iso 100 / f 1.8
          </span>
          <span className="flex items-center gap-1.5">
            <motion.span
              animate={{ opacity: [1, 0.35, 1] }}
              transition={{ repeat: Infinity, duration: 1.8 }}
              className="h-2 w-2 rounded-full bg-[#dba9a3]"
            />
            <span className="font-round text-[13px] font-medium tracking-wide text-[#3b3b3e]/70">live</span>
          </span>
        </div>

        {/* 焦距 */}
        <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-5 rounded-full border border-[#e8e2ce] bg-[#fdfbf2] px-6 py-2">
          {ZOOMS.map((z, i) => (
            <button
              key={z.label}
              onClick={() => setZoom(i)}
              disabled={!cam.ready}
              style={!cam.ready ? { opacity: 0.4 } : undefined}
              className={`font-round text-[13px] tracking-wide transition-colors ${
                zoom === i ? 'font-semibold text-[#3b3b3e]' : 'font-medium text-[#9d9da2]'
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>

        {/* 闪光动画 */}
        <AnimatePresence>
          {captured && (
            <motion.div
              initial={{ opacity: 0.9 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
              className="pointer-events-none absolute inset-0 bg-white"
            />
          )}
        </AnimatePresence>
      </motion.div>

      {/* 快门行：颜色跟随目标色 */}
      <div className="mt-4 flex items-center justify-center gap-14">
        <motion.button
          whileTap={{ scale: 0.85 }}
          onClick={async () => {
            // 真闪光灯（设备不支持时退化为视觉开关）
            const ok = await cam.toggleTorch();
            if (!ok) setFlash((f) => !f);
          }}
          className="flex h-11 w-11 items-center justify-center rounded-full border transition-colors"
          style={{
            borderColor: `${color.hex}`,
            background: flash || cam.torch ? color.hex : color.soft,
            color: flash || cam.torch ? '#fff' : '#3b3b3e',
          }}
          aria-label="闪光灯"
        >
          <Zap size={17} strokeWidth={1.6} />
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={shoot}
          className="flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 p-1.5"
          style={{ borderColor: goldSkin ? '#e8c97a' : color.hex, boxShadow: goldSkin ? '0 0 16px rgba(232,201,122,0.55)' : undefined }}
          aria-label="拍摄"
        >
          <motion.span
            animate={{ scale: [1, 1.04, 1] }}
            transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
            className="h-full w-full rounded-full"
            style={{ background: color.hex }}
          />
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.85, rotate: 180 }}
          onClick={cam.switchFacing}
          className="flex h-11 w-11 items-center justify-center rounded-full border transition-colors"
          style={{ borderColor: color.hex, background: color.soft, color: '#3b3b3e' }}
          aria-label="翻转镜头"
        >
          <SwitchCamera size={17} strokeWidth={1.6} />
        </motion.button>
      </div>

      {/* 开拍前：选择拍摄模式（自制圆角卡片，文字完整展示） */}
      <AnimatePresence>
        {mode === null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-[#3b3b3e]/25 px-8 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.85, y: 40, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              className="w-full max-w-[320px] rounded-[24px] bg-[#fdfbf2] p-6 shadow-float"
            >
              <p className="text-center font-round text-lg font-bold text-[#3b3b3e]">今天想怎么拍？</p>
              <p className="mt-3 text-center text-[13px] font-medium leading-relaxed text-[#6b6b70]">
                专注捕捉「{color.name}」，
                <br />
                还是把 12 种颜色都收进口袋？
              </p>
              <div className="mt-5 space-y-3">
                <Button block onClick={() => chooseMode('single')}>
                  🎯 一个颜色拍多张
                </Button>
                <Button type="primary" block onClick={() => chooseMode('multi')}>
                  🌈 收集不同颜色
                </Button>
              </div>
              <p className="mt-3 text-center text-[10px] font-medium text-[#b4a88e]">
                记住这次选择，以后可在「我的 → 设置」修改
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 拍立得弹层（居中对齐） */}
      <AnimatePresence>
        {capturedColor && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-[#3b3b3e]/25 backdrop-blur-[2px]"
          >
            <div className="flex flex-col items-center">
              <motion.div
                initial={{ scale: 0.5, y: 80, opacity: 0, rotate: -8 }}
                animate={{ scale: 1, y: 0, opacity: 1, rotate: -2 }}
                exit={{ scale: 0.7, y: 60, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 220, damping: 19 }}
                className="w-64 rounded-md bg-white p-3 pb-5 shadow-float"
              >
                {pendingImage ? (
                  <img src={pendingImage} alt="实拍" className="aspect-square w-full rounded-sm object-cover" />
                ) : (
                  <PhotoArt colorId={capturedColor.id} seed={66} className="aspect-square w-full rounded-sm" />
                )}
                <div className="mt-4 flex items-end justify-between px-1">
                  <div>
                    <p className="font-round text-lg font-semibold text-[#7c81d8]">{capturedColor.nameEn}</p>
                    <p className="mt-0.5 text-[11px] font-medium tracking-widest text-[#9d9da2]">
                      {capturedColor.name} · {capturedColor.hex}
                    </p>
                    {pendingRgb ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[9px] font-medium text-[#b4a88e]">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full border border-black/10"
                          style={{ background: `rgb(${pendingRgb[0]},${pendingRgb[1]},${pendingRgb[2]})` }}
                        />
                        识别自真实画面 rgb({pendingRgb.join(', ')})
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[9px] font-medium text-[#b4a88e]">
                        练习模式 · 识别结果为演示，开相机权限后才是真识别
                      </p>
                    )}
                  </div>
                  <span
                    className="h-5 w-5 shrink-0 rounded-full border border-black/5"
                    style={{ background: capturedColor.hex }}
                  />
                </div>

                {/* 颜色来源标签（可选，点一下激活，再点取消） */}
                <div className="mt-3 border-t border-dashed border-[#e8e2ce] px-1 pt-2.5">
                  <p className="text-[9px] font-semibold text-[#b4a88e]">它来自哪里？（可选）</p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {SOURCE_TAGS.map((t) => {
                      const on = pendingTag === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setPendingTag(on ? null : t.id)}
                          className={`flex items-center justify-center gap-1 rounded-full py-1.5 text-[9px] font-semibold transition-all active:scale-95 ${
                            on
                              ? 'bg-[#3b3b3e] text-white shadow-sm'
                              : 'bg-[#f4f0e2] text-[#8f8a75]'
                          }`}
                        >
                          <t.icon size={10} strokeWidth={2.2} />
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 北京行：命中主题色 → 可标记主题风物 */}
                {(() => {
                  const hits = matchThemeColors(capturedColor.hex);
                  if (hits.length === 0) return null;
                  const canMark = inBeijing(position?.lat, position?.lng);
                  const hitThemes = [...new Set(hits.map((h) => h.theme.id))].map((id) => BEIJING_THEMES[id - 1]);
                  return (
                    <div className="mt-3 border-t border-dashed border-[#e8e2ce] px-1 pt-2.5">
                      <p className="flex items-center gap-1 text-[9px] font-bold text-[#a84434]">
                        <Landmark size={10} strokeWidth={2.2} />
                        收进「北京行」诗集：{hits.map((h) => h.color.name).join('、')}
                      </p>
                      {canMark ? (
                        <>
                          <p className="mt-1.5 text-[8px] font-medium text-[#b4a88e]">
                            拍到的是哪一处风物？（可选，选一个）
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {hitThemes.flatMap((t) => t.objects).map((o) => {
                              const on = pendingBeijingObject === o.key;
                              return (
                                <button
                                  key={o.key}
                                  type="button"
                                  onClick={() => setPendingBeijingObject(on ? null : o.key)}
                                  className={`rounded-full px-2 py-1 text-[9px] font-semibold transition-all active:scale-95 ${
                                    on ? 'bg-[#a84434] text-white shadow-sm' : 'bg-[#f4f0e2] text-[#8f8a75]'
                                  }`}
                                >
                                  {o.sticker} {o.name}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <p className="mt-1 text-[8px] font-medium text-[#b4a88e]">
                          主题风物要亲自到北京才能标记哦 🏮
                        </p>
                      )}
                    </div>
                  );
                })()}
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="mt-7 flex items-center gap-3"
              >
                <Button icon={<RotateCcw size={13} />} onClick={() => { setCaptured(null); setPendingTag(null); setPendingBeijingObject(null); }}>
                  重新拍摄
                </Button>
                <Button type="primary" icon={<Check size={13} />} onClick={keep}>
                  收藏这一色
                </Button>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 成就解锁庆祝 */}
      <AnimatePresence>
        {newAch && <AchievementCelebration items={newAch} onClose={() => setNewAch(null)} />}
      </AnimatePresence>
    </div>
  );
}
