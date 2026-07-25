import type { EnrichedPhoto } from '@/data/photos';
import type { Animal } from '@/data/animals';

export interface CompositeSticker {
  /** 动物贴纸（与 emoji 二选一） */
  animal?: Animal;
  /** emoji 贴纸（成就奖励：🏆 / 🌈🐴） */
  emoji?: string;
  x: number;
  y: number;
  scale: number;
  rotate: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/**
 * 把「照片 + 贴纸 + 文案」合成为一张 JPEG data URL
 * （按查看模式的布局：照片满幅，贴纸/文案按屏幕坐标等比映射）
 */
export async function compositePhoto(opts: {
  photo: EnrichedPhoto;
  stickers: CompositeSticker[];
  caption?: string | null;
  viewW: number;
  viewH: number;
}): Promise<string> {
  const { photo, stickers, caption, viewW, viewH } = opts;
  const W = 1080;
  const H = Math.round((W * viewH) / Math.max(viewW, 1));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');

  // 底图
  const fillArt = () => {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, photo.color.hex);
    grad.addColorStop(1, photo.color.soft);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(59,59,62,0.7)';
    ctx.font = '600 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(photo.color.name, W / 2, H / 2 - 20);
    ctx.font = '500 40px sans-serif';
    ctx.fillStyle = 'rgba(59,59,62,0.45)';
    ctx.fillText(photo.color.hex, W / 2, H / 2 + 60);
  };
  if (photo.image) {
    try {
      const img = await loadImage(photo.image);
      drawCover(ctx, img, W, H);
    } catch {
      fillArt();
    }
  } else {
    fillArt();
  }

  // 贴纸（位置与屏幕显示一致：left 1/2, top 1/3 为锚点）
  const k = W / Math.max(viewW, 1);
  for (const st of stickers) {
    const cx = (viewW / 2 + st.x) * k;
    const cy = (viewH / 3 + st.y) * k;
    const size = 64 * st.scale * k;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((st.rotate * Math.PI) / 180);
    if (st.emoji) {
      ctx.font = `${size}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.emoji, 0, 0);
    } else if (st.animal?.img) {
      try {
        const img = await loadImage(st.animal.img);
        ctx.drawImage(img, -size / 2, -size / 2, size, size);
      } catch {
        /* 贴纸加载失败就跳过 */
      }
    } else if (st.animal) {
      ctx.font = `${size}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.animal.emoji, 0, 0);
    }
    ctx.restore();
  }

  // 文案
  if (caption) {
    ctx.fillStyle = 'rgba(253,251,242,0.88)';
    ctx.fillRect(0, H - 96, W, 96);
    ctx.fillStyle = 'rgba(59,59,62,0.85)';
    ctx.font = '600 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(caption, W / 2, H - 36);
  }

  return canvas.toDataURL('image/jpeg', 0.85);
}
