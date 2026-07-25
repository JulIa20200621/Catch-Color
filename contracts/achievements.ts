/** 成就系统：31 个成就的静态定义（前后端共享） */

export type AchievementTier = 'normal' | 'rare' | 'epic' | 'legend';
export type AchievementGroup = 'beginner' | 'collection' | 'social' | 'master' | 'hidden';
export type RewardType = 'outfit' | 'cameraSkin' | 'sticker' | 'avatarFrame' | 'animal';

export interface AchievementDef {
  id: string;
  name: string;
  /** 解锁条件文案 */
  desc: string;
  /** 徽章图标（lucide 图标名） */
  icon: string;
  tier: AchievementTier;
  group: AchievementGroup;
  /** 进度目标值 */
  goal: number;
  /** 奖励文案（徽章之外的实物奖励） */
  reward?: string;
  rewardType?: RewardType;
  /** 奖励标识：outfit=装扮名 / sticker=贴纸 emoji / animal=动物 id */
  rewardKey?: string;
}

export const TIER_META: Record<AchievementTier, { label: string; color: string; bg: string }> = {
  normal: { label: '小徽章', color: '#8a6d3b', bg: '#f4ead2' },
  rare: { label: '稀有徽章', color: '#4a6fa5', bg: '#e2ecf7' },
  epic: { label: '史诗徽章', color: '#7b5ea7', bg: '#ece4f5' },
  legend: { label: '传说徽章', color: '#b8860b', bg: '#f9efd0' },
};

export const GROUP_META: Record<AchievementGroup, { label: string; icon: string }> = {
  beginner: { label: '新手成就', icon: 'Sprout' },
  collection: { label: '图鉴成就', icon: 'Palette' },
  social: { label: '社区成就', icon: 'Users' },
  master: { label: '大师成就', icon: 'Crown' },
  hidden: { label: '隐藏成就', icon: 'CircleHelp' },
};

export const ACHIEVEMENTS: AchievementDef[] = [
  /* ---------- 新手成就 ---------- */
  { id: 'first-photo', name: '第一缕色彩', desc: '成功识别并保存第 1 张照片', icon: 'Rainbow', tier: 'normal', group: 'beginner', goal: 1 },
  { id: 'photos-10', name: '色彩学徒', desc: '累计识别并保存 10 张照片', icon: 'GraduationCap', tier: 'normal', group: 'beginner', goal: 10, reward: '小狐狸「基础围巾」装扮', rewardType: 'outfit', rewardKey: '基础围巾' },
  { id: 'photos-20', name: '色彩行者', desc: '累计识别并保存 20 张照片', icon: 'Footprints', tier: 'normal', group: 'beginner', goal: 20 },
  { id: 'photos-50', name: '色彩大师', desc: '累计识别并保存 50 张照片', icon: 'Medal', tier: 'rare', group: 'beginner', goal: 50, reward: '特殊「相机皮肤」', rewardType: 'cameraSkin', rewardKey: 'gold' },
  { id: 'first-animal', name: '初来乍到', desc: '首次解锁一个动物伙伴', icon: 'Egg', tier: 'normal', group: 'beginner', goal: 1 },
  { id: 'animals-5', name: '动物之友', desc: '累计解锁 5 个动物伙伴', icon: 'PawPrint', tier: 'normal', group: 'beginner', goal: 5 },
  { id: 'walk-7', name: '风雨无阻', desc: '累计拥有 7 天散步记录', icon: 'CloudRain', tier: 'normal', group: 'beginner', goal: 7 },
  { id: 'walk-30', name: '散步达人', desc: '累计拥有 30 天散步记录', icon: 'CalendarCheck', tier: 'rare', group: 'beginner', goal: 30 },
  { id: 'ball-first', name: '第一颗彩团', desc: '首次把一天的颜色凝结成彩团', icon: 'Sparkles', tier: 'normal', group: 'beginner', goal: 1 },
  { id: 'feed-first', name: '开饭啦', desc: '第一次用彩团喂养动物伙伴', icon: 'Utensils', tier: 'normal', group: 'beginner', goal: 1 },

  /* ---------- 图鉴成就 ---------- */
  { id: 'red-20', name: '红色探险家', desc: '累计捕捉 20 张红色系照片', icon: 'Apple', tier: 'normal', group: 'collection', goal: 20, reward: '小狐狸「探险家帽」装扮', rewardType: 'outfit', rewardKey: '探险家帽' },
  { id: 'blue-20', name: '蓝色梦想家', desc: '累计捕捉 20 张蓝色系照片', icon: 'Waves', tier: 'normal', group: 'collection', goal: 20, reward: '小蓝鹊「飞行员眼镜」装扮', rewardType: 'outfit', rewardKey: '飞行员眼镜' },
  { id: 'green-20', name: '绿色守护者', desc: '累计捕捉 20 张绿色系照片', icon: 'Leaf', tier: 'normal', group: 'collection', goal: 20, reward: '小树蛙「荷叶帽」装扮', rewardType: 'outfit', rewardKey: '荷叶帽' },
  { id: 'yellow-20', name: '黄色小太阳', desc: '累计捕捉 20 张黄色系照片', icon: 'Sun', tier: 'normal', group: 'collection', goal: 20 },
  { id: 'palette-15', name: '色盘初成', desc: '色盘中累计拥有 15 种不同的颜色', icon: 'Palette', tier: 'rare', group: 'collection', goal: 15 },
  { id: 'palette-50', name: '色彩百科全书', desc: '色盘中累计拥有 50 种不同的颜色', icon: 'BookOpen', tier: 'epic', group: 'collection', goal: 50 },
  { id: 'rainbow-day', name: '一日彩虹', desc: '同一天内集齐红、橙、黄、绿、蓝、紫六色', icon: 'Rainbow', tier: 'rare', group: 'collection', goal: 1, reward: '「彩虹小马」限时动物贴纸', rewardType: 'sticker', rewardKey: '🌈🐴' },
  { id: 'rare-5', name: '稀有发现', desc: '累计识别 5 种稀有颜色（靛青、品红、橄榄绿…）', icon: 'Gem', tier: 'rare', group: 'collection', goal: 5 },
  { id: 'night-10', name: '夜行者', desc: '在 21:00 - 05:00 之间累计保存 10 张照片', icon: 'Moon', tier: 'normal', group: 'collection', goal: 10, reward: '小黑猫「夜光项圈」装扮', rewardType: 'outfit', rewardKey: '夜光项圈' },
  { id: 'feed-10', name: '细心饲养员', desc: '累计用彩团喂养动物伙伴 10 次', icon: 'Heart', tier: 'rare', group: 'collection', goal: 10 },

  /* ---------- 社区成就 ---------- */
  { id: 'pk-first', name: '初次交锋', desc: '完成第一次好友 PK', icon: 'Swords', tier: 'normal', group: 'social', goal: 1 },
  { id: 'pk-win-10', name: '常胜将军', desc: '在好友 PK 中累计获胜 10 次', icon: 'Trophy', tier: 'rare', group: 'social', goal: 10, reward: '「冠军奖杯」贴纸', rewardType: 'sticker', rewardKey: '🏆' },
  { id: 'pk-win-30', name: '独孤求败', desc: '在好友 PK 中累计获胜 30 次', icon: 'Sword', tier: 'epic', group: 'social', goal: 30 },
  { id: 'buddy-5', name: '最佳拍档', desc: '与同一位好友累计同行（PK）5 次', icon: 'Handshake', tier: 'normal', group: 'social', goal: 5, reward: '双人同行纪念相框' },
  { id: 'squad-3', name: '散步天团', desc: '与 3 位及以上不同好友各同行过至少 1 次', icon: 'Users', tier: 'rare', group: 'social', goal: 3 },
  { id: 'friends-10', name: '社交达人', desc: '拥有 10 位好友', icon: 'Mail', tier: 'normal', group: 'social', goal: 10 },
  { id: 'likes-100', name: '社区之星', desc: '自己发布的帖子累计获得 100 个赞', icon: 'Star', tier: 'rare', group: 'social', goal: 100 },
  { id: 'events-3', name: '话题引领者', desc: '参与官方活动并发布作品累计 3 次', icon: 'Megaphone', tier: 'normal', group: 'social', goal: 3 },

  /* ---------- 大师成就 ---------- */
  { id: 'photos-1000', name: '千彩之眼', desc: '累计识别并保存 1000 张照片', icon: 'Eye', tier: 'epic', group: 'master', goal: 1000, reward: '专属「大师色盘」头像框', rewardType: 'avatarFrame', rewardKey: 'masterPalette' },
  { id: 'distance-100', name: '万里之行', desc: '散步轨迹总里程达到 100 公里', icon: 'Route', tier: 'rare', group: 'master', goal: 100 },
  { id: 'cities-10', name: '全球旅人', desc: '在 10 个不同的城市/地区有过拍照记录', icon: 'Plane', tier: 'epic', group: 'master', goal: 10 },
  { id: 'animals-all', name: '动物守护者', desc: '解锁全部 20 个动物伙伴', icon: 'Shield', tier: 'legend', group: 'master', goal: 20, reward: '隐藏动物伙伴「金色小麒麟」', rewardType: 'animal', rewardKey: 'kirin' },
  { id: 'palette-all', name: '完美色盘', desc: '集齐红橙黄绿蓝紫粉棕白黑灰青 12 个主色系', icon: 'Target', tier: 'legend', group: 'master', goal: 12 },
  { id: 'stage-partner', name: '心灵伙伴', desc: '首次有动物伙伴进入「伙伴期」', icon: 'Award', tier: 'rare', group: 'master', goal: 1 },

  /* ---------- 隐藏成就 ---------- */
  { id: 'sky-first', name: '抬头看看', desc: '首次成功识别到「天空的颜色」（纯色天空）', icon: 'Cloud', tier: 'normal', group: 'hidden', goal: 1 },
];

/** 成就 id → 定义 */
export const ACHIEVEMENT_MAP = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

/* ---------- 稀有颜色配置（按实际拍摄 hex 的色相判定，后台可改） ---------- */

export interface RareColorDef {
  key: string;
  name: string;
  test: (h: number, s: number, l: number) => boolean;
}

export const RARE_COLORS: RareColorDef[] = [
  { key: 'indigo', name: '靛青', test: (h, s) => h >= 230 && h <= 265 && s > 0.3 },
  { key: 'magenta', name: '品红', test: (h, s) => h >= 300 && h <= 330 && s > 0.3 },
  { key: 'olive', name: '橄榄绿', test: (h, s, l) => h >= 60 && h <= 85 && s > 0.2 && l < 0.55 },
  { key: 'turquoise', name: '绿松石', test: (h, s) => h >= 168 && h <= 185 && s > 0.3 },
  { key: 'burgundy', name: '勃艮第红', test: (h, s, l) => (h >= 340 || h <= 10) && s > 0.3 && l < 0.35 },
  { key: 'champagne', name: '香槟金', test: (h, s, l) => h >= 40 && h <= 55 && s >= 0.15 && s <= 0.45 && l > 0.6 },
];

/** hex → hsl（供稀有颜色判定；与前端 colorMatch 的 rgbToHsl 同算法） */
export function hexToHsl(hex: string): [number, number, number] {
  const m = hex.replace('#', '');
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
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
