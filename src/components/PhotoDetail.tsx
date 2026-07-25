import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Sticker, Share2, Trash2, Plus, RotateCw, Wand2, Check, Download, ImagePlus, Send } from 'lucide-react';
import { Modal, Button, Notification } from 'animal-island-ui';
import PhotoThumb from './PhotoThumb';
import type { EnrichedPhoto } from '@/data/photos';
import { getSourceTag } from '@/data/sourceTags';
import { BEIJING_THEMES } from '@contracts/beijing';
import { ANIMALS, animalUnlockNeed, type Animal } from '@/data/animals';
import { usePhotos } from '@/hooks/usePhotos';
import AnimalIcon from './AnimalIcon';
import { trpc } from '@/providers/trpc';
import { compositePhoto } from '@/lib/composite';

interface StickerItem {
  key: number;
  /** 动物贴纸（与 emoji 二选一） */
  animal?: Animal;
  /** emoji 贴纸（成就奖励：🏆 / 🌈🐴） */
  emoji?: string;
  x: number;
  y: number;
  scale: number;
  rotate: number;
}

/** 手势贴纸：单指拖动 / 双指捏合缩放旋转 / 轻点选中 */
function StickerView({
  st,
  selected,
  onSelect,
  onPatch,
}: {
  st: StickerItem;
  selected: boolean;
  onSelect: () => void;
  onPatch: (p: Partial<StickerItem>) => void;
}) {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | { kind: 'move'; startX: number; startY: number; baseX: number; baseY: number; moved: boolean }
    | { kind: 'pinch'; d0: number; s0: number; a0: number; r0: number }
    | null
  >(null);
  const live = useRef(st);
  live.current = st;

  const distAngle = () => {
    const [p1, p2] = [...pointers.current.values()];
    return {
      d: Math.hypot(p2.x - p1.x, p2.y - p1.y),
      a: (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI,
    };
  };

  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 1) {
          gesture.current = {
            kind: 'move',
            startX: e.clientX,
            startY: e.clientY,
            baseX: live.current.x,
            baseY: live.current.y,
            moved: false,
          };
        } else if (pointers.current.size === 2) {
          const { d, a } = distAngle();
          gesture.current = {
            kind: 'pinch',
            d0: d,
            s0: live.current.scale,
            a0: a,
            r0: live.current.rotate,
          };
        }
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const g = gesture.current;
        if (!g) return;
        if (g.kind === 'pinch' && pointers.current.size >= 2) {
          const { d, a } = distAngle();
          onPatch({
            scale: Math.min(3, Math.max(0.4, g.s0 * (d / Math.max(g.d0, 1)))),
            rotate: g.r0 + (a - g.a0),
          });
        } else if (g.kind === 'move') {
          const dx = e.clientX - g.startX;
          const dy = e.clientY - g.startY;
          if (Math.abs(dx) + Math.abs(dy) > 6) g.moved = true;
          onPatch({ x: g.baseX + dx, y: g.baseY + dy });
        }
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        const g = gesture.current;
        if (pointers.current.size === 0) {
          if (g?.kind === 'move' && !g.moved) onSelect();
          gesture.current = null;
        } else if (pointers.current.size === 1) {
          const [p] = [...pointers.current.values()];
          gesture.current = {
            kind: 'move',
            startX: p.x,
            startY: p.y,
            baseX: live.current.x,
            baseY: live.current.y,
            moved: true,
          };
        }
      }}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      className={`absolute left-1/2 top-1/3 z-10 cursor-grab touch-none select-none active:cursor-grabbing ${
        selected ? 'rounded-lg outline-dashed outline-2 outline-white/90' : ''
      }`}
      style={{
        transform: `translate(${st.x}px, ${st.y}px) rotate(${st.rotate}deg) scale(${st.scale})`,
      }}
    >
      <div className="pointer-events-none">
        {st.emoji ? (
          <span style={{ fontSize: 52, lineHeight: 1 }}>{st.emoji}</span>
        ) : st.animal ? (
          <AnimalIcon animal={st.animal} size={64} />
        ) : null}
      </div>
    </div>
  );
}

type Template = 'none' | 'meta' | 'hex' | 'poem';
type Ratio = '1:1' | '3:4' | '4:3' | '9:16';

const TEMPLATES: { key: Template; label: string }[] = [
  { key: 'none', label: '无文案' },
  { key: 'meta', label: '时间地点' },
  { key: 'hex', label: '色号' },
  { key: 'poem', label: '诗句 / 自定义' },
];

const RATIOS: { key: Ratio; cls: string }[] = [
  { key: '1:1', cls: 'aspect-square' },
  { key: '3:4', cls: 'aspect-[3/4]' },
  { key: '4:3', cls: 'aspect-[4/3]' },
  { key: '9:16', cls: 'aspect-[9/16]' },
];

/** 全屏照片详情：贴纸 / 编辑 / 分享 / 删除 */
export default function PhotoDetail({
  photo,
  photos = [photo],
  onPhotoChange,
  onClose,
}: {
  photo: EnrichedPhoto;
  photos?: EnrichedPhoto[];
  onPhotoChange?: (photo: EnrichedPhoto) => void;
  onClose: () => void;
}) {
  const [stickers, setStickers] = useState<StickerItem[]>([]);
  const [stickerPanel, setStickerPanel] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const keyRef = useRef(0);

  /* 编辑器 */
  const [editing, setEditing] = useState(false);
  const [template, setTemplate] = useState<Template>('meta');
  const [ratio, setRatio] = useState<Ratio>('3:4');
  const [poem, setPoem] = useState('把夏天折进信纸里。');
  const [imgPos, setImgPos] = useState({ x: 0, y: 0 });
  const frameRef = useRef<HTMLDivElement>(null);

  /* 查看大图：单指拖动已放大照片，双指捏合缩放 */
  const [previewScale, setPreviewScale] = useState(1);
  const [previewPos, setPreviewPos] = useState({ x: 0, y: 0 });
  const previewPointers = useRef(new Map<number, { x: number; y: number }>());
  const previewGesture = useRef<
    | { kind: 'drag'; x: number; y: number; baseX: number; baseY: number; browsing: boolean }
    | { kind: 'pinch'; distance: number; scale: number; baseX: number; baseY: number }
    | null
  >(null);
  const previewDistance = () => {
    const [first, second] = [...previewPointers.current.values()];
    return Math.hypot(second.x - first.x, second.y - first.y);
  };
  const currentIndex = Math.max(0, photos.findIndex((item) => item.id === photo.id));
  const [browserOffset, setBrowserOffset] = useState(0);
  const [browserDirection, setBrowserDirection] = useState<1 | -1>(1);
  const resetPreview = () => {
    setPreviewScale(1);
    setPreviewPos({ x: 0, y: 0 });
    setBrowserOffset(0);
    previewPointers.current.clear();
    previewGesture.current = null;
  };
  const switchPhoto = (direction: -1 | 1) => {
    const next = photos[currentIndex + direction];
    if (!next) return;
    setBrowserDirection(direction);
    resetPreview();
    setStickers([]);
    setSelected(null);
    onPhotoChange?.(next);
  };

  /* 贴纸池：真实已解锁的动物（基础 1 张/色、新居民 10 张/色）+ 成就奖励 emoji 贴纸 */
  const { photos: myPhotos } = usePhotos();
  const colorCounts = new Map<string, number>();
  for (const p of myPhotos) colorCounts.set(p.colorId, (colorCounts.get(p.colorId) ?? 0) + 1);
  const unlockedAnimals = ANIMALS.filter(
    (a) => !a.hidden && (colorCounts.get(a.colorId) ?? 0) >= animalUnlockNeed(a),
  );
  const achIdsQuery = trpc.achievement.unlockedIds.useQuery();
  const achIds = new Set(achIdsQuery.data ?? []);
  /* 「北京行」已收集风物 → 解锁对应贴纸 */
  const beijingQuery = trpc.event.beijingStatus.useQuery();
  const eventStickers: string[] = (beijingQuery.data?.themes ?? []).flatMap((t) => {
    const theme = BEIJING_THEMES[t.themeId - 1];
    return theme ? theme.objects.filter((o) => t.objects.includes(o.key)).map((o) => o.sticker) : [];
  });

  const bonusStickers: string[] = [
    ...(achIds.has('pk-win-10') ? ['🏆'] : []),
    ...(achIds.has('rainbow-day') ? ['🌈🐴'] : []),
    ...eventStickers,
  ];

  const utils = trpc.useUtils();
  const removePhoto = trpc.photos.remove.useMutation({
    onSuccess: () => utils.photos.list.invalidate(),
  });

  const addSticker = (animal: Animal) => {
    keyRef.current += 1;
    const k = keyRef.current;
    setStickers((s) => [...s, { key: k, animal, x: 0, y: 0, scale: 1, rotate: 0 }]);
    setSelected(k);
    setStickerPanel(false);
  };

  const addEmojiSticker = (emoji: string) => {
    keyRef.current += 1;
    const k = keyRef.current;
    setStickers((s) => [...s, { key: k, emoji, x: 0, y: 0, scale: 1, rotate: 0 }]);
    setSelected(k);
    setStickerPanel(false);
  };

  const patch = (key: number, p: Partial<StickerItem>) =>
    setStickers((s) => s.map((it) => (it.key === key ? { ...it, ...p } : it)));

  /* 真实导出与分享 */
  const [exporting, setExporting] = useState(false);
  const createPost = trpc.community.create.useMutation({
    onSuccess: () => utils.community.feed.invalidate(),
  });
  const saveCopy = trpc.photos.create.useMutation({
    onSuccess: () => utils.photos.list.invalidate(),
  });

  const doExport = async (): Promise<string | null> => {
    const rect = areaRef.current?.getBoundingClientRect();
    try {
      return await compositePhoto({
        photo,
        stickers,
        caption: caption || null,
        viewW: rect?.width ?? 350,
        viewH: rect?.height ?? 500,
      });
    } catch {
      return null;
    }
  };

  /** 保存到本地相册（下载 JPEG） */
  const saveLocal = async () => {
    setShareOpen(false);
    setExporting(true);
    const url = await doExport();
    setExporting(false);
    if (!url) {
      Notification.warning({ message: '导出失败，再试一次吧', position: 'top' });
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = `color-catch-${photo.color.name}.jpg`;
    a.click();
    Notification.success({ message: '已保存到本地相册 📥', position: 'top' });
  };

  /** 存入应用相册（作为新照片） */
  const saveToAlbum = async () => {
    setShareOpen(false);
    setExporting(true);
    const url = await doExport();
    setExporting(false);
    if (!url) {
      Notification.warning({ message: '导出失败，再试一次吧', position: 'top' });
      return;
    }
    saveCopy.mutate({
      colorId: photo.colorId,
      colorName: photo.color.name,
      colorHex: photo.color.hex,
      title: `${photo.title}·作品`,
      location: photo.location,
      seed: photo.seed,
      image: url,
      lat: photo.lat ?? undefined,
      lng: photo.lng ?? undefined,
    });
    Notification.success({ message: '已存入应用相册 🖼️', position: 'top' });
  };

  /** 发布到社区 */
  const publishToCommunity = async () => {
    setShareOpen(false);
    setExporting(true);
    const url = await doExport();
    setExporting(false);
    if (!url) {
      Notification.warning({ message: '导出失败，再试一次吧', position: 'top' });
      return;
    }
    createPost.mutate({
      colorId: photo.colorId,
      text: caption || photo.title,
      seed: photo.seed,
      image: url,
    });
    Notification.success({ message: '已发布到社区 🌿', position: 'top' });
  };

  const doDelete = () => {
    setDeleteOpen(false);
    removePhoto.mutate({ id: photo.id });
    Notification.success({ message: '已删除这张照片', position: 'top' });
    setTimeout(onClose, 400);
  };

  const caption =
    template === 'meta'
      ? `${photo.date.replace('-', '月')}日 ${photo.time}${photo.location === '未记录位置' ? '' : ` · ${photo.location}`}`
      : template === 'hex'
        ? `${photo.color.nameEn} ${photo.color.hex}`
        : template === 'poem'
          ? poem
          : '';

  const ratioCls = RATIOS.find((r) => r.key === ratio)!.cls;

  /* ---------- 编辑模式 ---------- */
  if (editing) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 z-50 flex flex-col bg-[#f8f8f0]"
      >
        <div className="flex items-center justify-between px-5 pt-3">
          <p className="font-round text-lg font-semibold text-[#3b3b3e]">编辑照片</p>
          <button
            onClick={() => setEditing(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]/70"
          >
            <X size={16} />
          </button>
        </div>

        {/* 画框 */}
        <div className="flex flex-1 items-center justify-center px-8">
          <motion.div layout className="w-full max-w-[300px] rounded-md bg-white p-3 pb-4 shadow-float">
            <div ref={frameRef} className={`relative w-full overflow-hidden rounded-sm ${ratioCls}`}>
              <motion.div
                drag
                dragMomentum={false}
                dragConstraints={frameRef}
                dragElastic={0.1}
                onDragEnd={(_, info) => setImgPos((p) => ({ x: p.x + info.offset.x, y: p.y + info.offset.y }))}
                style={{ x: imgPos.x, y: imgPos.y }}
                className="absolute -inset-8 cursor-grab active:cursor-grabbing"
              >
                <PhotoThumb photo={photo} className="absolute inset-0 h-full w-full object-cover" />
              </motion.div>
            </div>
            {caption && (
              <p className="mt-3 truncate px-1 text-center font-round text-[11px] font-medium text-[#6b6b70]">
                {caption}
              </p>
            )}
          </motion.div>
        </div>
        <p className="text-center text-[10px] font-medium text-[#b4a88e]">按住照片拖动，调整它在画框里的位置</p>

        {/* 编辑工具 */}
        <div className="px-5 pb-8 pt-3">
          <p className="text-[11px] font-semibold text-[#9d9da2]">文案模板</p>
          <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar">
            {TEMPLATES.map((t) => (
              <button
                key={t.key}
                onClick={() => setTemplate(t.key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 font-round text-[11px] font-semibold transition-colors ${
                  template === t.key ? 'bg-[#2e2e31] text-white' : 'border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {template === 'poem' && (
            <input
              value={poem}
              onChange={(e) => setPoem(e.target.value)}
              placeholder="写一句属于你的话…"
              className="mt-2 w-full rounded-full border border-[#e8e2ce] bg-[#fdfbf2] px-4 py-2 text-[12px] font-medium outline-none placeholder:text-[#b4a88e]"
            />
          )}

          <p className="mt-4 text-[11px] font-semibold text-[#9d9da2]">画框比例</p>
          <div className="mt-2 flex gap-2">
            {RATIOS.map((r) => (
              <button
                key={r.key}
                onClick={() => { setRatio(r.key); setImgPos({ x: 0, y: 0 }); }}
                className={`rounded-full px-3.5 py-1.5 font-round text-[11px] font-semibold transition-colors ${
                  ratio === r.key ? 'bg-[#2e2e31] text-white' : 'border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]'
                }`}
              >
                {r.key}
              </button>
            ))}
          </div>

          <div className="mt-5">
            <Button
              type="primary"
              block
              icon={<Check size={14} />}
              onClick={() => {
                setEditing(false);
                Notification.success({ message: '已保存到作品集 🖼️', position: 'top' });
              }}
            >
              完成
            </Button>
          </div>
        </div>
      </motion.div>
    );
  }

  /* ---------- 查看模式 ---------- */
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-50 flex flex-col bg-[#f8f8f0]"
    >
      {/* 顶栏 */}
      <div className="flex items-center justify-between px-5 pt-3">
        <div>
          <p className="font-round text-lg font-semibold text-[#3b3b3e]">{photo.color.name}</p>
          <p className="text-[11px] font-medium tracking-widest text-[#9d9da2]">{photo.color.hex} · {currentIndex + 1}/{photos.length}</p>
        </div>
        <button
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]/70"
        >
          <X size={16} />
        </button>
      </div>

      {/* 照片区：默认占满父容器宽度；双指缩放，放大后可单指拖动 */}
      <div
        className="relative mx-5 mt-4 flex-1 overflow-hidden bg-black/5 touch-none"
        ref={areaRef}
        onPointerDown={(event) => {
          if (event.target !== event.currentTarget) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          previewPointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          if (previewPointers.current.size === 1) {
            previewGesture.current = {
              kind: 'drag', x: event.clientX, y: event.clientY, baseX: previewPos.x, baseY: previewPos.y, browsing: previewScale === 1,
            };
          } else if (previewPointers.current.size === 2) {
            previewGesture.current = {
              kind: 'pinch', distance: previewDistance(), scale: previewScale, baseX: previewPos.x, baseY: previewPos.y,
            };
          }
        }}
        onPointerMove={(event) => {
          if (!previewPointers.current.has(event.pointerId)) return;
          previewPointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
          const gesture = previewGesture.current;
          if (!gesture) return;
          if (gesture.kind === 'pinch' && previewPointers.current.size >= 2) {
            setPreviewScale(Math.min(4, Math.max(1, gesture.scale * (previewDistance() / Math.max(gesture.distance, 1)))));
          } else if (gesture.kind === 'drag') {
            const dx = event.clientX - gesture.x;
            const dy = event.clientY - gesture.y;
            if (gesture.browsing) setBrowserOffset(dx);
            else setPreviewPos({ x: gesture.baseX + dx, y: gesture.baseY + dy });
          }
        }}
        onPointerUp={(event) => {
          const gesture = previewGesture.current;
          if (gesture?.kind === 'drag' && gesture.browsing) {
            const dx = event.clientX - gesture.x;
            const threshold = Math.min(80, (areaRef.current?.clientWidth ?? 320) * 0.18);
            if (Math.abs(dx) > threshold) switchPhoto(dx < 0 ? 1 : -1);
            else setBrowserOffset(0);
          }
          previewPointers.current.delete(event.pointerId);
          if (previewPointers.current.size === 0) previewGesture.current = null;
        }}
        onPointerCancel={(event) => {
          previewPointers.current.delete(event.pointerId);
          previewGesture.current = null;
        }}
        onDoubleClick={() => {
          setPreviewScale((scale) => scale === 1 ? 2 : 1);
          setPreviewPos({ x: 0, y: 0 });
        }}
      >
        <AnimatePresence initial={false} custom={browserDirection} mode="popLayout">
          <motion.div
            key={photo.id}
            custom={browserDirection}
            initial={(direction) => ({ x: direction * 36, opacity: 0 })}
            animate={{ scale: previewScale, x: previewPos.x + browserOffset, y: previewPos.y, opacity: 1 }}
            exit={(direction) => ({ x: direction * -36, opacity: 0 })}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="pointer-events-none w-full origin-center"
          >
            <PhotoThumb photo={photo} fit="contain" className="block h-auto w-full" />
          </motion.div>
        </AnimatePresence>
        {stickers.map((st) => (
          <StickerView
            key={st.key}
            st={st}
            selected={selected === st.key}
            onSelect={() => setSelected(st.key)}
            onPatch={(p) => patch(st.key, p)}
          />
        ))}

        {/* 贴纸编辑小工具条 */}
        {selected !== null && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-3 py-2 shadow-float"
          >
            <span className="px-1 text-[9px] font-medium text-[#9d9da2]">双指捏合缩放</span>
            <span className="h-3 w-px bg-[#e8e2ce]" />
            <button
              className="flex items-center gap-1 font-round text-[11px] font-semibold text-[#3b3b3e]"
              onClick={() => {
                const st = stickers.find((s) => s.key === selected);
                if (st) patch(selected, { rotate: st.rotate + 30 });
              }}
            >
              <RotateCw size={13} /> 旋转
            </button>
            <span className="h-3 w-px bg-[#e8e2ce]" />
            <button
              className="flex items-center gap-1 font-round text-[11px] font-semibold text-[#d65f5f]"
              onClick={() => {
                setStickers((s) => s.filter((it) => it.key !== selected));
                setSelected(null);
              }}
            >
              <Trash2 size={13} /> 移除
            </button>
          </motion.div>
        )}
      </div>

      {/* 时间地点 + 来源标签 */}
      <p className="mt-3 flex items-center px-5 text-[12px] font-medium text-[#9d9da2]">
        📅 {photo.date.replace('-', '月')}日 {photo.time}
        {photo.location === '未记录位置' ? '' : ` · 📍 ${photo.location}`}
        {(() => {
          const tag = getSourceTag(photo.sourceTag);
          if (!tag) return null;
          return (
            <span className="ml-2 flex items-center gap-1 rounded-full bg-[#f4f0e2] px-2 py-0.5 text-[9px] font-semibold text-[#8f8a75]">
              <tag.icon size={10} strokeWidth={2.2} />
              {tag.label}
            </span>
          );
        })()}
      </p>

      {/* 底部操作栏 */}
      <div className="mt-3 grid grid-cols-4 gap-2 px-5 pb-8">
        <Button icon={<Sticker size={14} />} onClick={() => setStickerPanel((v) => !v)}>
          贴纸
        </Button>
        <Button icon={<Wand2 size={14} />} onClick={() => setEditing(true)}>
          编辑
        </Button>
        <Button icon={<Share2 size={14} />} onClick={() => setShareOpen(true)}>
          分享
        </Button>
        <Button icon={<Trash2 size={14} />} onClick={() => setDeleteOpen(true)}>
          删除
        </Button>
      </div>

      {/* 贴纸选择面板：已解锁动物 */}
      <AnimatePresence>
        {stickerPanel && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="absolute bottom-24 left-4 right-4 z-10 rounded-2xl border border-[#e8e2ce] bg-[#fdfbf2] p-4 shadow-float"
          >
            <p className="font-round text-[12px] font-semibold text-[#3b3b3e]">选择一只已解锁的伙伴</p>
            <div className="mt-3 flex gap-3 overflow-x-auto no-scrollbar">
              {bonusStickers.map((e) => (
                <button key={e} onClick={() => addEmojiSticker(e)} className="flex shrink-0 flex-col items-center gap-1">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f9efd0] text-[26px] shadow-sm ring-1 ring-[#e8d9a8]">
                    {e}
                  </span>
                  <span className="text-[9px] font-semibold text-[#b8860b]">成就</span>
                </button>
              ))}
              {unlockedAnimals.map((a) => (
                <button key={a.id} onClick={() => addSticker(a)} className="flex shrink-0 flex-col items-center gap-1">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm">
                    <AnimalIcon animal={a} size={38} />
                  </span>
                  <span className="text-[9px] font-medium text-[#9d9da2]">{a.name.slice(-3)}</span>
                </button>
              ))}
              <span className="flex shrink-0 items-center text-[10px] font-medium text-[#b4a88e]">
                <Plus size={12} className="mr-1" /> 集齐更多颜色解锁新贴纸
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 分享选择 */}
      <Modal
        open={shareOpen}
        title="分享这张照片"
        typewriter={false}
        width={300}
        onClose={() => setShareOpen(false)}
        footer={
          <>
            <Button block icon={<Send size={13} />} disabled={exporting} onClick={publishToCommunity}>发布到社区</Button>
            <Button block icon={<ImagePlus size={13} />} disabled={exporting} onClick={saveToAlbum}>存入应用相册</Button>
            <Button type="primary" block icon={<Download size={13} />} disabled={exporting} onClick={saveLocal}>
              {exporting ? '生成中…' : '保存到本地相册'}
            </Button>
          </>
        }
      >
        <p className="text-center text-[12px] font-medium opacity-75">
          想把「{photo.color.name}」带去哪里？
          <br />
          <span className="text-[10px] opacity-60">会把贴纸和文案一起合成一张图</span>
        </p>
      </Modal>

      {/* 删除二次确认 */}
      <Modal
        open={deleteOpen}
        title="确定删除吗？"
        typewriter={false}
        width={300}
        onClose={() => setDeleteOpen(false)}
        footer={
          <>
            <Button onClick={() => setDeleteOpen(false)}>再想想</Button>
            <Button type="primary" onClick={doDelete}>确定删除</Button>
          </>
        }
      >
        <p className="text-center text-[12px] font-medium leading-relaxed opacity-75">
          「{photo.title}」删除后就不能恢复了哦。
        </p>
      </Modal>
    </motion.div>
  );
}
