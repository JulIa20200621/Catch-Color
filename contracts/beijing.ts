/**
 * 「北京行 · 红墙绿瓦间」常驻地域活动的全部静态定义。
 * 主题色按 hex 的 HSL 判定（复用稀有颜色的做法），主题物靠用户手动标记收集。
 * 软性开放：主题色人人可集，主题物仅北京地理围栏内的照片可收集。
 */

/* ---------- 地理围栏（北京大致范围） ---------- */
export const BEIJING_BBOX = { latMin: 39.4, latMax: 41.1, lngMin: 115.4, lngMax: 117.5 };

export function inBeijing(lat?: number | null, lng?: number | null): boolean {
  if (lat == null || lng == null) return true; // 无 GPS：荣誉制放行
  return (
    lat >= BEIJING_BBOX.latMin && lat <= BEIJING_BBOX.latMax &&
    lng >= BEIJING_BBOX.lngMin && lng <= BEIJING_BBOX.lngMax
  );
}

/* ---------- HSL 工具 ---------- */
export function hexToHslBeijing(hex: string): { h: number; s: number; l: number } {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h, s, l };
}

/* ---------- 主题色 ---------- */
export interface ThemeColor {
  key: string;
  name: string;
  displayHex: string;
  test: (h: number, s: number, l: number) => boolean;
}

export interface ThemeObject {
  key: string;
  name: string;
  sticker: string; // 收集后解锁的照片贴纸（emoji）
}

export interface BeijingTheme {
  id: number; // 1-4
  key: string;
  title: string;
  poem: string;
  colors: ThemeColor[];
  objects: ThemeObject[];
  /** 主题完成奖励：动物装扮 */
  outfitAnimalId: string;
  outfitName: string;
  /** 完成本主题解锁的专属徽章；主题三无专属徽章（大满贯计入权重） */
  badgeId: string | null;
}

export const BEIJING_THEMES: BeijingTheme[] = [
  {
    id: 1,
    key: 'lake',
    title: '湖山拼色',
    poem: '湖蓝铺底，琉璃描金，晚霞一烧，山水便有了光。',
    colors: [
      { key: 'lakeBlue', name: '湖蓝', displayHex: '#6FA8C9', test: (h, s, l) => h >= 190 && h <= 215 && s > 0.25 && l > 0.45 },
      { key: 'glazeGold', name: '琉璃金', displayHex: '#D9A441', test: (h, s, l) => h >= 38 && h <= 52 && s > 0.45 && l > 0.45 && l < 0.7 },
      { key: 'sunsetRed', name: '晚霞红', displayHex: '#D96A5B', test: (h, s, l) => (h <= 15 || h >= 350) && s > 0.4 && l > 0.5 },
    ],
    objects: [
      { key: 'bridge', name: '孔桥穿洞', sticker: '🌉' },
      { key: 'lakeWave', name: '湖水波', sticker: '🌊' },
      { key: 'corridor', name: '长廊彩绘', sticker: '🖼️' },
    ],
    outfitAnimalId: 'bird',
    outfitName: '京剧脸谱',
    badgeId: 'kunming',
  },
  {
    id: 2,
    key: 'cypress',
    title: '古柏听风',
    poem: '古柏把风声揉成绿，方砖把岁月踩成灰，枫叶一来，秋天就红了。',
    colors: [
      { key: 'cypressGreen', name: '古柏绿', displayHex: '#5A7A52', test: (h, s, l) => h >= 90 && h <= 140 && s > 0.15 && s < 0.5 && l > 0.25 && l < 0.5 },
      { key: 'brickGray', name: '方砖灰', displayHex: '#9C9C96', test: (h, s, l) => s < 0.12 && l >= 0.35 && l <= 0.6 },
      { key: 'mapleRed', name: '枫叶红', displayHex: '#C24B3F', test: (h, s, l) => (h <= 12 || h >= 352) && s > 0.45 && l >= 0.35 && l <= 0.55 },
    ],
    objects: [
      { key: 'ginkgo', name: '银杏大道', sticker: '🍂' },
      { key: 'cypressWall', name: '红墙与古柏', sticker: '🌳' },
      { key: 'autumnSun', name: '秋日暖阳', sticker: '🌤️' },
    ],
    outfitAnimalId: 'fox',
    outfitName: '旗头',
    badgeId: 'guanse',
  },
  {
    id: 3,
    key: 'alley',
    title: '巷陌藏颜',
    poem: '朱门半掩，瓦灰听雨，绿藤悄悄爬上墙头。',
    colors: [
      { key: 'vermilion', name: '朱红门', displayHex: '#B03A2E', test: (h, s, l) => h >= 5 && h <= 18 && s > 0.55 && l >= 0.35 && l <= 0.6 },
      { key: 'tileGray', name: '瓦灰墙', displayHex: '#A8A8A0', test: (h, s, l) => s < 0.1 && l > 0.45 && l <= 0.75 },
      { key: 'vineGreen', name: '绿藤影', displayHex: '#6E8B5E', test: (h, s, l) => h >= 80 && h <= 120 && s > 0.25 && l > 0.4 },
    ],
    objects: [
      { key: 'forbiddenCity', name: '故宫', sticker: '🏯' },
      { key: 'siheyuan', name: '四合院', sticker: '🏠' },
      { key: 'hutong', name: '老胡同', sticker: '🏮' },
      { key: 'dappled', name: '檐下斑驳光影', sticker: '🌓' },
    ],
    outfitAnimalId: 'hamster',
    outfitName: '瓜皮帽',
    badgeId: null, // 主题三不设专属徽章，「红墙·初遇」由任意首主题解锁
  },
  {
    id: 4,
    key: 'food',
    title: '舌尖上的颜色',
    poem: '人间烟火色，最抚凡人心。',
    colors: [
      { key: 'fireworkOrange', name: '烟火橙', displayHex: '#E08A4C', test: (h, s, l) => h >= 20 && h <= 38 && s > 0.45 && l > 0.45 && l < 0.7 },
    ],
    objects: [
      { key: 'tanghulu', name: '糖葫芦', sticker: '🍡' },
      { key: 'sweetPotato', name: '烤红薯', sticker: '🍠' },
      { key: 'hotpot', name: '铜锅涮肉', sticker: '🍲' },
      { key: 'wandouhuang', name: '豌豆黄', sticker: '🍮' },
    ],
    outfitAnimalId: 'hedgehog',
    outfitName: '糖葫芦围裙',
    badgeId: 'renjian',
  },
];

/* ---------- 徽章 ---------- */
export interface BeijingBadge {
  id: string;
  name: string;
  desc: string;
  icon: string; // lucide 图标名
}

export const BEIJING_BADGES: BeijingBadge[] = [
  { id: 'chuyu', name: '红墙·初遇', desc: '完成任意一个主题', icon: 'Landmark' },
  { id: 'kunming', name: '蓝波·昆明', desc: '完成主题「湖山拼色」', icon: 'Waves' },
  { id: 'guanse', name: '绿瓦·观色', desc: '完成主题「古柏听风」', icon: 'Leaf' },
  { id: 'renjian', name: '烟火·人间', desc: '完成主题「舌尖上的颜色」', icon: 'Flame' },
  { id: 'huanghun', name: '金辉·黄昏', desc: '在 17-19 点的黄昏里拍到晚霞红或琉璃金', icon: 'Sunset' },
  { id: 'fangcun', name: '方寸·北京', desc: '四个主题全部完成', icon: 'BookOpen' },
];

/* ---------- 文案 ---------- */
export const BEIJING_EVENT = {
  title: '北京行 · 红墙绿瓦间',
  intro: '红墙圈住了时光，绿瓦托起了四季。你在北京走一趟，把颜色装进口袋。',
  slogan: '我把北京的颜色，装进了一本诗集里',
  slogan2: '红墙绿瓦是底色，人间烟火是亮色。你只管走走停停，剩下的，交给颜色。',
};

/** 某 hex 命中了哪些主题色（一张照片可同时命中多个主题色） */
export function matchThemeColors(hex: string): { theme: BeijingTheme; color: ThemeColor }[] {
  const { h, s, l } = hexToHslBeijing(hex);
  const hits: { theme: BeijingTheme; color: ThemeColor }[] = [];
  for (const theme of BEIJING_THEMES) {
    for (const color of theme.colors) {
      if (color.test(h, s, l)) hits.push({ theme, color });
    }
  }
  return hits;
}

export function themeOf(themeId: number): BeijingTheme {
  return BEIJING_THEMES[themeId - 1];
}

export function objectOf(themeId: number, key: string): ThemeObject | undefined {
  return themeOf(themeId).objects.find((o) => o.key === key);
}
