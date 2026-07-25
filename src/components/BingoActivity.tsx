import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Heart, Share2, Gift, Check, PenLine } from 'lucide-react';
import { Button, Drawer, Notification } from 'animal-island-ui';
import PhotoThumb from './PhotoThumb';
import { getColor } from '@/data/colors';
import { usePhotos } from '@/hooks/usePhotos';
import { trpc } from '@/providers/trpc';
import {
  BINGO_COLORS,
  BINGO_REWARD_POINTS,
  BINGO_TARGET_LIKES,
  type BingoCell,
} from '@contracts/demo-data';

const emptyCells = (): BingoCell[] =>
  BINGO_COLORS.map((id) => ({ colorId: id, photoId: null, note: '' }));

/** 九宫格颜色挑战：填满 9 格 → 发布 → 转发集赞 → 达标兑奖 */
export default function BingoActivity({ onClose }: { onClose: () => void }) {
  const { photos } = usePhotos();
  const utils = trpc.useUtils();
  const bingoQuery = trpc.bingo.current.useQuery();
  const bingo = bingoQuery.data ?? null;

  const [cells, setCells] = useState<BingoCell[]>(emptyCells());
  const [pickerIdx, setPickerIdx] = useState<number | null>(null);
  const [pickerNote, setPickerNote] = useState('');
  const [pickerPhoto, setPickerPhoto] = useState<number | null>(null);
  const [shared, setShared] = useState(false); // 转发朋友圈（一次性 +6）
  const [rewardOpen, setRewardOpen] = useState(false);

  const published = bingo?.status === 'published';
  const likes = bingo?.likes ?? 0;
  const claimed = (bingo?.rewardClaimed ?? 0) > 0;
  const filled = cells.filter((c) => c.photoId !== null).length;

  /* 云端数据同步到本地草稿 */
  useEffect(() => {
    if (!bingo) return;
    if (bingo.cells.length === 9) setCells(bingo.cells);
  }, [bingo]);

  const invalidate = () => utils.bingo.current.invalidate();

  const saveMut = trpc.bingo.save.useMutation();
  const publishMut = trpc.bingo.publish.useMutation({
    onSuccess: () => {
      invalidate();
      Notification.success({ message: '九宫格已发布，喊好友来点赞吧 🎉', position: 'top' });
      // 发布成功，好友先来一波赞
      setTimeout(() => addLikesMut.mutate({ count: 5 }), 800);
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });
  const addLikesMut = trpc.bingo.addLikes.useMutation({ onSuccess: invalidate });
  const claimMut = trpc.bingo.claimReward.useMutation({
    onSuccess: () => {
      invalidate();
      setRewardOpen(true);
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });

  const photosOfColor = useMemo(() => {
    if (pickerIdx === null) return [];
    const colorId = cells[pickerIdx].colorId;
    return photos.filter((p) => p.colorId === colorId);
  }, [pickerIdx, cells, photos]);

  const openPicker = (idx: number) => {
    setPickerIdx(idx);
    setPickerPhoto(cells[idx].photoId);
    setPickerNote(cells[idx].note);
  };

  const confirmPicker = () => {
    if (pickerIdx === null) return;
    if (pickerPhoto === null) {
      Notification.warning({ message: '选一张照片放进这一格吧', position: 'top' });
      return;
    }
    const next = cells.map((c, i) =>
      i === pickerIdx ? { ...c, photoId: pickerPhoto, note: pickerNote.trim() } : c,
    );
    setCells(next);
    setPickerIdx(null);
    saveMut.mutate({ cells: next });
  };

  const photoOf = (id: number | null) => photos.find((p) => p.id === id) ?? null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
      className="absolute inset-0 z-50 flex flex-col overflow-y-auto bg-[#f8f8f0] px-5 pb-8 pt-12 no-scrollbar"
    >
      {/* 头部 */}
      <div className="flex items-start justify-between">
        <div>
          <p className="font-round text-lg font-bold text-[#3b3b3e]">九宫格颜色挑战</p>
          <p className="mt-0.5 text-[11px] font-medium text-[#9d9da2]">
            {published
              ? '已发布！转发集赞，达标就能兑奖'
              : '用你的照片填满 9 种颜色，每格写一句小巧思'}
          </p>
        </div>
        <button
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]/70"
        >
          <X size={16} />
        </button>
      </div>

      {/* 进度 / 集赞进度 */}
      {!published ? (
        <div className="mt-4 flex items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#eee8d6]">
            <motion.div
              className="h-full rounded-full bg-[#a88a3b]"
              animate={{ width: `${(filled / 9) * 100}%` }}
            />
          </div>
          <span className="font-round text-[11px] font-semibold text-[#a88a3b]">{filled}/9</span>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl bg-white/70 p-4 text-center shadow-book">
          <div className="flex items-end justify-center gap-1">
            <motion.span
              key={likes}
              initial={{ scale: 1.4 }}
              animate={{ scale: 1 }}
              className="font-round text-4xl font-bold text-[#d65f5f]"
            >
              {likes}
            </motion.span>
            <span className="pb-1 text-[12px] font-semibold text-[#9d9da2]">/ {BINGO_TARGET_LIKES} 赞</span>
          </div>
          <div className="mx-auto mt-2 h-2 w-48 overflow-hidden rounded-full bg-[#eee8d6]">
            <motion.div
              className="h-full rounded-full bg-[#d65f5f]"
              animate={{ width: `${Math.min(100, (likes / BINGO_TARGET_LIKES) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* 九宫格 */}
      <div className="mt-4 grid grid-cols-3 gap-2">
        {cells.map((cell, i) => {
          const c = getColor(cell.colorId);
          const photo = photoOf(cell.photoId);
          return (
            <motion.button
              key={cell.colorId}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.04 }}
              whileTap={published ? undefined : { scale: 0.94 }}
              onClick={() => !published && openPicker(i)}
              className="relative aspect-square overflow-hidden rounded-2xl shadow-book"
              style={{ background: `linear-gradient(160deg, ${c.hex}, ${c.soft})` }}
            >
              {photo ? (
                <>
                  <PhotoThumb photo={photo} className="absolute inset-0 h-full w-full object-cover" />
                  {cell.note && (
                    <span className="absolute bottom-1 left-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/85">
                      <PenLine size={9} className="text-[#6b6b70]" />
                    </span>
                  )}
                </>
              ) : (
                <span className="flex h-full flex-col items-center justify-center gap-1">
                  <span className="font-round text-[11px] font-semibold text-[#3b3b3e]/70">{c.name}</span>
                  {!published && <span className="text-[9px] font-medium text-[#3b3b3e]/40">点我填格</span>}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      {/* 底部操作 */}
      {!published ? (
        <div className="mt-6">
          <Button
            type="primary"
            block
            disabled={filled < 9 || publishMut.isPending}
            onClick={() => publishMut.mutate()}
          >
            {filled < 9 ? `还差 ${9 - filled} 格，继续填吧` : '发布九宫格 🎉'}
          </Button>
          <p className="mt-2 text-center text-[10px] font-medium text-[#b4a88e]">
            填满 9 格后发布，好友点赞满 {BINGO_TARGET_LIKES} 即可兑奖
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {claimed ? (
            <div className="rounded-[20px] bg-white/70 py-4 text-center shadow-book">
              <p className="text-2xl">🏅</p>
              <p className="mt-1 font-round text-[13px] font-bold text-[#3b3b3e]">奖励已领取</p>
              <p className="mt-0.5 text-[10px] font-medium text-[#9d9da2]">「九宫格收藏家」徽章 + {BINGO_REWARD_POINTS} 调色积分</p>
            </div>
          ) : likes >= BINGO_TARGET_LIKES ? (
            <Button type="primary" block icon={<Gift size={14} />} onClick={() => claimMut.mutate()} disabled={claimMut.isPending}>
              🎁 达标啦，点击兑奖！
            </Button>
          ) : (
            <>
              <Button
                type="primary"
                block
                icon={<Heart size={14} />}
                disabled={addLikesMut.isPending}
                onClick={() => addLikesMut.mutate({ count: 3 + Math.floor(Math.random() * 6) })}
              >
                喊好友来点赞（+3~8）
              </Button>
              <Button
                block
                icon={<Share2 size={14} />}
                disabled={shared}
                onClick={() => {
                  setShared(true);
                  addLikesMut.mutate({ count: 6 });
                  Notification.success({ message: '已转发到朋友圈，赞在路上啦', position: 'top' });
                }}
              >
                {shared ? '已转发朋友圈 ✓' : '转发到朋友圈（+6）'}
              </Button>
            </>
          )}
        </div>
      )}

      {/* 填格抽屉 */}
      <Drawer
        open={pickerIdx !== null}
        placement="bottom"
        height="70%"
        className="phone-drawer"
        title={pickerIdx !== null ? `${getColor(cells[pickerIdx].colorId).name} 这一格` : undefined}
        onClose={() => setPickerIdx(null)}
      >
        {pickerIdx !== null && (
          <div className="pb-4">
            <p className="text-[11px] font-semibold opacity-70">选一张这个颜色的照片</p>
            <div className="mt-2 grid max-h-56 grid-cols-4 gap-1.5 overflow-y-auto no-scrollbar">
              {photosOfColor.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPickerPhoto(p.id)}
                  className={`relative rounded-lg transition-transform ${pickerPhoto === p.id ? 'scale-95 ring-2 ring-[#7c81d8]' : ''}`}
                >
                  <PhotoThumb photo={p} className="aspect-square w-full rounded-lg" />
                  {pickerPhoto === p.id && (
                    <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#7c81d8] text-white">
                      <Check size={10} />
                    </span>
                  )}
                </button>
              ))}
              {photosOfColor.length === 0 && (
                <p className="col-span-4 py-6 text-center text-[11px] font-medium opacity-60">
                  还没有这个颜色的照片，先去拍一张吧 📷
                </p>
              )}
            </div>
            <p className="mt-4 text-[11px] font-semibold opacity-70">写一句小巧思（可留白）</p>
            <textarea
              value={pickerNote}
              onChange={(e) => setPickerNote(e.target.value.slice(0, 50))}
              placeholder="比如：在便利店门口撞见的～"
              rows={2}
              className="mt-2 w-full resize-none rounded-xl bg-white/70 p-3 text-[12px] font-medium leading-relaxed text-[#3b3b3e] outline-none placeholder:text-[#b4a88e]"
            />
            <div className="mt-3">
              <Button type="primary" block onClick={confirmPicker}>放进这一格</Button>
            </div>
          </div>
        )}
      </Drawer>

      {/* 兑奖成功 */}
      <AnimatePresence>
        {rewardOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[60] flex items-center justify-center bg-[#3b3b3e]/30 px-10 backdrop-blur-[2px]"
          >
            {/* 彩带 */}
            {Array.from({ length: 18 }).map((_, i) => (
              <motion.span
                key={i}
                initial={{ y: -40, x: (i % 6) * 56 - 140, opacity: 1, rotate: 0 }}
                animate={{ y: 500, rotate: 360 + i * 40, opacity: 0 }}
                transition={{ duration: 1.8 + (i % 4) * 0.3, delay: i * 0.06 }}
                className="pointer-events-none absolute top-0 text-lg"
              >
                {['🎉', '🎊', '⭐', '🌈'][i % 4]}
              </motion.span>
            ))}
            <motion.div
              initial={{ scale: 0.6, y: 40, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              className="w-full max-w-[300px] rounded-[24px] bg-[#fdfbf2] p-6 text-center shadow-float"
            >
              <p className="text-4xl">🏅</p>
              <p className="mt-3 font-round text-lg font-bold text-[#3b3b3e]">兑奖成功！</p>
              <p className="mt-2 text-[12px] font-medium leading-relaxed text-[#6b6b70]">
                获得「九宫格收藏家」徽章
                <br />
                调色积分 +{BINGO_REWARD_POINTS} 🎨
              </p>
              <div className="mt-5">
                <Button type="primary" block onClick={() => setRewardOpen(false)}>
                  太棒啦
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
