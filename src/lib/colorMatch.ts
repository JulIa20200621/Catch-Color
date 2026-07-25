/** 真实取色：从相机画面采样颜色并映射到 12 标准色 */

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

/** 把任意 RGB 映射到 12 标准色 id */
export function mapRgbToColorId(r: number, g: number, b: number): string {
  const [h, s, l] = rgbToHsl(r, g, b);

  // 低饱和：消色系（黑 / 白 / 灰 / 棕）
  // 现实中没有纯白，白纸/白墙在自然光下 l 通常只有 0.65~0.8，所以阈值放宽
  if (s < 0.16) {
    if (l > 0.68) return 'white';
    if (l < 0.2) return 'black';
    return 'gray';
  }
  // 略带颜色的亮部（米色墙、浅色衣物）也优先认成白色
  if (s < 0.3 && l > 0.75) return 'white';
  // 棕色：橙黄相 + 偏暗
  if (h >= 14 && h <= 48 && l < 0.45) return 'brown';
  // 暗部偏黑
  if (l < 0.16) return 'black';

  if (h < 12 || h >= 348) return 'red';
  if (h < 42) return 'orange';
  if (h < 68) return 'yellow';
  if (h < 158) return 'green';
  if (h < 196) return 'cyan';
  if (h < 254) return 'blue';
  if (h < 292) return 'purple';
  return 'pink';
}

export interface CapturedFrame {
  /** 识别到的 12 标准色 id */
  colorId: string;
  /** 采样点的实际 RGB（可用于展示「真实颜色」） */
  rgb: [number, number, number];
  /** 压缩后的 JPEG data URL */
  image: string;
  /** 是否「纯色天空」（天蓝/日落橙，隐藏成就「抬头看看」用） */
  skyLike: boolean;
}

/** 天空色判定：画面足够纯（主导桶占比高）且色相落在天蓝/日落橙区间 */
function judgeSky(r: number, g: number, b: number, purity: number): boolean {
  if (purity < 0.5) return false;
  const [h, s, l] = rgbToHsl(r, g, b);
  const skyBlue = h >= 195 && h <= 230 && s > 0.28 && l > 0.5;
  const sunsetOrange = h >= 15 && h <= 42 && s > 0.45 && l > 0.55;
  return skyBlue || sunsetOrange;
}

/**
 * 从 <video> 抓一帧：
 * - 整帧压缩成 JPEG（真照片）
 * - 中心 50% 区域做「主导色」分析：
 *   饱和度加权色相直方图找主峰 → 峰内像素取平均 = 主导色
 *   （避免大区域平均把鲜艳物体冲成灰色）
 * - 几乎没有饱和像素时视为消色场景，用整体平均色判定黑白灰
 */
export function captureVideoFrame(video: HTMLVideoElement, zoom = 1): CapturedFrame | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  // 先按取景器比例居中裁切横屏流，再应用数码变焦，保证拍摄内容与预览一致。
  const previewAspect = video.clientWidth / video.clientHeight;
  let visibleW = vw;
  let visibleH = vh;
  if (Number.isFinite(previewAspect) && previewAspect > 0) {
    if (vw / vh > previewAspect) visibleW = vh * previewAspect;
    else visibleH = vw / previewAspect;
  }
  const cropW = visibleW / zoom;
  const cropH = visibleH / zoom;
  const cropX = (vw - cropW) / 2;
  const cropY = (vh - cropH) / 2;

  const canvas = document.createElement('canvas');
  // 保留取景器裁剪后的原始尺寸（最高 1280px 宽），避免相册大图被 480px 缩略尺寸放大后发糊。
  const MAX_W = 1280;
  const scale = Math.min(1, MAX_W / cropW);
  canvas.width = Math.round(cropW * scale);
  canvas.height = Math.round(cropH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, canvas.width, canvas.height);

  const image = canvas.toDataURL('image/jpeg', 0.9);

  const rw = Math.round(canvas.width * 0.5);
  const rh = Math.round(canvas.height * 0.5);
  const rx = Math.round((canvas.width - rw) / 2);
  const ry = Math.round((canvas.height - rh) / 2);
  const data = ctx.getImageData(rx, ry, rw, rh).data;

  const NBINS = 36; // 10° 一个色相桶
  const bins = new Float64Array(NBINS);
  const binPixels: number[][] = Array.from({ length: NBINS }, () => []);
  let totalN = 0;
  let satN = 0;
  let sumR = 0, sumG = 0, sumB = 0;

  for (let i = 0; i < data.length; i += 4 * 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    totalN += 1;
    sumR += r; sumG += g; sumB += b;
    const [h, s, l] = rgbToHsl(r, g, b);
    if (s >= 0.22 && l > 0.1 && l < 0.9) {
      satN += 1;
      const bin = Math.min(NBINS - 1, Math.floor(h / 10));
      bins[bin] += s;
      if (binPixels[bin].length < 600) binPixels[bin].push(r, g, b);
    }
  }

  // 消色场景（墙、水泥、阴天…）：整体平均后走黑白灰棕逻辑
  if (satN < totalN * 0.08) {
    const r = Math.round(sumR / totalN);
    const g = Math.round(sumG / totalN);
    const b = Math.round(sumB / totalN);
    return { colorId: mapRgbToColorId(r, g, b), rgb: [r, g, b], image, skyLike: false };
  }

  // 主导色：主峰桶内像素的平均
  let peak = 0;
  for (let i = 1; i < NBINS; i++) if (bins[i] > bins[peak]) peak = i;
  const px = binPixels[peak];
  let r = 0, g = 0, b = 0;
  const n = px.length / 3;
  for (let i = 0; i < px.length; i += 3) {
    r += px[i]; g += px[i + 1]; b += px[i + 2];
  }
  r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);

  // 纯度：主峰权重占比（天空是大面积纯色）
  let totalW = 0;
  for (let i = 0; i < NBINS; i++) totalW += bins[i];
  const purity = totalW > 0 ? bins[peak] / totalW : 0;

  return { colorId: mapRgbToColorId(r, g, b), rgb: [r, g, b], image, skyLike: judgeSky(r, g, b, purity) };
}
