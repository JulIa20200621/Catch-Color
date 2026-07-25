import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Download, ImagePlus, Check } from 'lucide-react';
import { Button, Notification } from 'animal-island-ui';
import PhotoThumb from './PhotoThumb';
import type { EnrichedPhoto } from '@/data/photos';
import { usePhotos } from '@/hooks/usePhotos';
import { trpc } from '@/providers/trpc';

type TemplateKey = 'duo' | 'trio' | 'quad' | 'strip';

const TEMPLATES: { key: TemplateKey; label: string; cells: number }[] = [
  { key: 'duo', label: '左右双格', cells: 2 },
  { key: 'trio', label: '一大两小', cells: 3 },
  { key: 'quad', label: '四宫格', cells: 4 },
  { key: 'strip', label: '色卡三联', cells: 3 },
];

const W = 900;
const H = 1200;
const PAD = 44;
const GAP = 24;

interface CellRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function layoutOf(tpl: TemplateKey): CellRect[] {
  const cw = W - PAD * 2;
  const ch = H - PAD * 2;
  switch (tpl) {
    case 'duo': {
      const w = (cw - GAP) / 2;
      return [
        { x: PAD, y: PAD, w, h: ch },
        { x: PAD + w + GAP, y: PAD, w, h: ch },
      ];
    }
    case 'trio': {
      const wL = cw * 0.62;
      const wR = cw - wL - GAP;
      const hR = (ch - GAP) / 2;
      return [
        { x: PAD, y: PAD, w: wL, h: ch },
        { x: PAD + wL + GAP, y: PAD, w: wR, h: hR },
        { x: PAD + wL + GAP, y: PAD + hR + GAP, w: wR, h: hR },
      ];
    }
    case 'quad': {
      const w = (cw - GAP) / 2;
      const h = (ch - GAP) / 2;
      return [
        { x: PAD, y: PAD, w, h },
        { x: PAD + w + GAP, y: PAD, w, h },
        { x: PAD, y: PAD + h + GAP, w, h },
        { x: PAD + w + GAP, y: PAD + h + GAP, w, h },
      ];
    }
    case 'strip': {
      const h = (ch - GAP * 2) / 3;
      return [0, 1, 2].map((i) => ({ x: PAD, y: PAD + i * (h + GAP), w: cw, h }));
    }
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  r: CellRect,
) {
  const s = Math.max(r.w / img.width, r.h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, r.x + (r.w - dw) / 2, r.y + (r.h - dh) / 2, dw, dh);
}

function clipRound(ctx: CanvasRenderingContext2D, r: CellRect, radius: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(r.x, r.y, r.w, r.h, radius);
  else ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
}

/** 拼接图：颜色卡 + 照片的多图模板，可存为新照片或下载 */
export default function CollageMaker({ onClose }: { onClose: () => void }) {
  const { photos } = usePhotos();
  const utils = trpc.useUtils();
  const [tpl, setTpl] = useState<TemplateKey>('quad');
  const [picked, setPicked] = useState<number[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [exportUrl, setExportUrl] = useState<string | null>(null);

  const need = TEMPLATES.find((t) => t.key === tpl)!.cells;
  const pickedPhotos = useMemo(
    () => picked.map((id) => photos.find((p) => p.id === id)).filter(Boolean) as EnrichedPhoto[],
    [picked, photos],
  );

  const togglePick = (id: number) => {
    setPicked((list) =>
      list.includes(id)
        ? list.filter((x) => x !== id)
        : list.length < need
          ? [...list, id]
          : [...list.slice(1), id], // 满了就挤掉最早的一张
    );
  };

  /* 画布绘制 */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 背景
      ctx.fillStyle = '#fdfbf2';
      ctx.fillRect(0, 0, W, H);

      const cells = layoutOf(tpl);
      for (let i = 0; i < cells.length; i++) {
        const r = cells[i];
        const photo = pickedPhotos[i];
        ctx.save();
        clipRound(ctx, r, 28);
        if (!photo) {
          // 空格：虚线提示
          ctx.fillStyle = '#f1ecdc';
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.fillStyle = '#b4a88e';
          ctx.font = '500 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('选一张照片', r.x + r.w / 2, r.y + r.h / 2 + 12);
        } else if (photo.image) {
          try {
            const img = await loadImage(photo.image);
            if (cancelled) return;
            drawCover(ctx, img, r);
          } catch {
            ctx.fillStyle = photo.color.hex;
            ctx.fillRect(r.x, r.y, r.w, r.h);
          }
        } else {
          // 无实拍图：画颜色卡
          const grad = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
          grad.addColorStop(0, photo.color.hex);
          grad.addColorStop(1, photo.color.soft);
          ctx.fillStyle = grad;
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.fillStyle = 'rgba(59,59,62,0.75)';
          ctx.font = '600 40px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(photo.color.name, r.x + r.w / 2, r.y + r.h / 2 - 8);
          ctx.font = '500 26px sans-serif';
          ctx.fillStyle = 'rgba(59,59,62,0.45)';
          ctx.fillText(photo.color.hex, r.x + r.w / 2, r.y + r.h / 2 + 36);
        }
        // 底部色名条（有图时）
        if (photo?.image) {
          ctx.fillStyle = 'rgba(253,251,242,0.85)';
          const barH = 56;
          ctx.fillRect(r.x, r.y + r.h - barH, r.w, barH);
          ctx.fillStyle = 'rgba(59,59,62,0.8)';
          ctx.font = '600 26px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(photo.color.name, r.x + 24, r.y + r.h - 20);
          ctx.fillStyle = photo.color.hex;
          ctx.beginPath();
          ctx.arc(r.x + r.w - 34, r.y + r.h - barH / 2, 14, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 角标
      ctx.fillStyle = 'rgba(59,59,62,0.35)';
      ctx.font = '500 22px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Color Catch 🎨', W - PAD, H - 14);

      if (!cancelled) setExportUrl(canvas.toDataURL('image/jpeg', 0.86));
    })();
    return () => {
      cancelled = true;
    };
  }, [tpl, pickedPhotos]);

  const saveMut = trpc.photos.create.useMutation({
    onSuccess: () => {
      utils.photos.list.invalidate();
      Notification.success({ message: '拼接图已存进相册 🖼️', position: 'top' });
    },
  });

  const saveAsPhoto = () => {
    if (!exportUrl || pickedPhotos.length === 0) return;
    const first = pickedPhotos[0];
    saveMut.mutate({
      colorId: first.colorId,
      colorName: first.color.name,
      colorHex: first.color.hex,
      title: `${TEMPLATES.find((t) => t.key === tpl)!.label}拼接色卡`,
      location: '拼接工坊',
      seed: Math.floor(Math.random() * 900) + 100,
      image: exportUrl,
    });
  };

  const download = () => {
    if (!exportUrl) return;
    const a = document.createElement('a');
    a.href = exportUrl;
    a.download = 'color-catch-拼接图.jpg';
    a.click();
  };

  const ready = pickedPhotos.length === need;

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
          <p className="font-round text-lg font-bold text-[#3b3b3e]">拼接工坊</p>
          <p className="mt-0.5 text-[11px] font-medium text-[#9d9da2]">
            把几张照片和颜色卡拼成一张大图
          </p>
        </div>
        <button
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]/70"
        >
          <X size={16} />
        </button>
      </div>

      {/* 模板 */}
      <div className="mt-4 flex gap-2">
        {TEMPLATES.map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setTpl(t.key);
              setPicked([]);
            }}
            className={`flex-1 rounded-full py-2 font-round text-[11px] font-semibold transition-colors ${
              tpl === t.key
                ? 'bg-[#3b3b3e] text-white'
                : 'bg-white/70 text-[#6b6b70] shadow-book'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 预览 */}
      <div className="mt-4 flex justify-center">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="w-full max-w-[280px] rounded-2xl shadow-float"
        />
      </div>

      {/* 选照片 */}
      <p className="mt-5 text-[11px] font-semibold opacity-70">
        选 {need} 张照片（已选 {picked.length}/{need}）
      </p>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {photos.map((p) => {
          const order = picked.indexOf(p.id);
          return (
            <button
              key={p.id}
              onClick={() => togglePick(p.id)}
              className={`relative rounded-lg transition-transform ${order >= 0 ? 'scale-95 ring-2 ring-[#7c81d8]' : ''}`}
            >
              <PhotoThumb photo={p} className="aspect-square w-full rounded-lg" />
              {order >= 0 && (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#7c81d8] font-round text-[9px] font-bold text-white">
                  {order + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 操作 */}
      <div className="mt-6 flex gap-3">
        <Button block icon={<Download size={14} />} disabled={!ready} onClick={download}>
          下载图片
        </Button>
        <Button
          type="primary"
          block
          icon={<ImagePlus size={14} />}
          disabled={!ready || saveMut.isPending}
          onClick={saveAsPhoto}
        >
          存为新照片
        </Button>
      </div>
      {!ready && (
        <p className="mt-2 text-center text-[10px] font-medium text-[#b4a88e]">
          <Check size={10} className="mr-0.5 inline" />
          选满 {need} 张后就能导出啦
        </p>
      )}
    </motion.div>
  );
}
