export interface Animal {
  id: string;
  name: string;
  emoji: string;
  img?: string; // 真实插画（缺图时回退 emoji）
  colorId: string;
  personality: string;
  unlocked: boolean;
  /** 隐藏动物（不进颜色图鉴体系，如成就奖励的金色小麒麟） */
  hidden?: boolean;
}

/** 12 色 · 20 只动物伙伴（同色动物相邻排列） */
export const ANIMALS: Animal[] = [
  { id: 'fox', name: '冒险家小狐狸', emoji: '🦊', img: '/animals/fox.png', colorId: 'red', personality: '充满好奇心，总是第一个冲向下一个街角，尾巴尖沾着樱桃红的晚霞。', unlocked: true },
  { id: 'redpanda', name: '探险家小熊猫', emoji: '🐼', img: '/animals/redpanda.png', colorId: 'red', personality: '戴着探险帽的红棕小勇士，背包里装着地图和勇气，专走没人走过的枫红小路。', unlocked: true },
  { id: 'squirrel', name: '收藏家小松鼠', emoji: '🐿️', img: '/animals/squirrel.png', colorId: 'orange', personality: '爱收集果实，口袋里永远装着一颗蜜柑，走路都透着满足的橙香。', unlocked: true },
  { id: 'deer', name: '森林小梅花鹿', emoji: '🦌', img: '/animals/deer.png', colorId: 'orange', personality: '披着红披肩的小鹿，蹄声轻轻踏过橘色的落叶，出现时整片树林都安静下来。', unlocked: true },
  { id: 'duck', name: '阳光小黄鸭', emoji: '🐥', img: '/animals/duck.png', colorId: 'yellow', personality: '阳光开朗，最喜欢雨后的水洼，一摇一摆把好心情传染给整条街。', unlocked: true },
  { id: 'hamster', name: '侦探小仓鼠', emoji: '🐹', img: '/animals/hamster.png', colorId: 'yellow', personality: '戴着侦探帽的金黄小侦探，任何一粒阳光味的线索都逃不过它的圆眼睛。', unlocked: true },
  { id: 'frog', name: '探路小树蛙', emoji: '🐸', img: '/animals/frog.png', colorId: 'green', personality: '擅长发现隐藏道路，荷叶背面是它的秘密基地，总能带你抄近道。', unlocked: true },
  { id: 'lizard', name: '安静小蜥蜴', emoji: '🦎', img: '/animals/lizard.png', colorId: 'cyan', personality: '薄荷青色的小隐士，趴在溪边石头上一动不动，帮你留意每一处水光。', unlocked: true },
  { id: 'bird', name: '旅行家小蓝鹊', emoji: '🐦', img: '/animals/bird.png', colorId: 'blue', personality: '向往自由，每天清晨把第一片蓝天唱给你听，翅膀下藏着远方的风。', unlocked: true },
  { id: 'octopus', name: '神秘小章鱼', emoji: '🐙', img: '/animals/octopus.png', colorId: 'purple', personality: '充满神秘感，八只手各执一颗紫色贝壳，只在黄昏时分悄悄出现。', unlocked: false },
  { id: 'flamingo', name: '优雅小火烈鸟', emoji: '🦩', img: '/animals/flamingo.png', colorId: 'pink', personality: '优雅温柔，单脚立在粉色的暮色里，连倒影都美得不像话。', unlocked: false },
  { id: 'bear', name: '踏实小棕熊', emoji: '🐻', img: '/animals/bear.png', colorId: 'brown', personality: '憨厚踏实，闻起来像刚出炉的可可饼干，累了可以靠在它背上歇一会儿。', unlocked: false },
  { id: 'hedgehog', name: '酷盖小刺猬', emoji: '🦔', img: '/animals/hedgehog.png', colorId: 'brown', personality: '戴墨镜的酷盖，其实手里总捏着一朵小黄花，扎人的刺下面是最软的心。', unlocked: false },
  { id: 'otter', name: '渔夫小水獭', emoji: '🦦', img: '/animals/otter.png', colorId: 'brown', personality: '抱着战利品的小渔夫，河边的每一块鹅卵石都认识它，笑声比水花还响。', unlocked: false },
  { id: 'cat', name: '外冷内热小黑猫', emoji: '🐈‍⬛', img: '/animals/cat.png', colorId: 'black', personality: '外冷内热，表面上爱答不理，其实每晚都悄悄跟在你身后陪你散步。', unlocked: false },
  { id: 'mole', name: '魔法师小鼹鼠', emoji: '🐭', img: '/animals/mole.png', colorId: 'black', personality: '戴蓝尖帽的地下魔法师，挥挥小爪子就能把黑夜变成柔软的被子。', unlocked: false },
  { id: 'rabbit', name: '希望小白兔', emoji: '🐰', img: '/animals/rabbit.png', colorId: 'white', personality: '象征新生与希望，像一团软乎乎的云，出现的地方总有好事发生。', unlocked: false },
  { id: 'dog', name: '国王小狗狗', emoji: '🐶', img: '/animals/dog.png', colorId: 'white', personality: '戴着小皇冠的白毛国王，巡行领地时尾巴摇成螺旋桨，臣民是整条街的云朵。', unlocked: false },
  { id: 'koala', name: '沉稳小考拉', emoji: '🐨', img: '/animals/koala.png', colorId: 'gray', personality: '沉稳安静，抱着树枝慢慢打盹，教你在匆忙的世界里慢下来。', unlocked: false },
  { id: 'raccoon', name: '干饭小浣熊', emoji: '🦝', img: '/animals/raccoon.png', colorId: 'gray', personality: '抱着薯条盒的干饭王，灰色的黄昏是它的餐桌布，吃饱了就冲你眯眼笑。', unlocked: false },
];

/* ---------- 解锁规则 ---------- */

/**
 * 第二批 8 只新居民：需对应颜色累计拍满 10 张才解锁（成就制）；
 * 基础 12 只捕到对应颜色即点亮。
 */
const NEW_ANIMAL_IDS = new Set(['redpanda', 'deer', 'hamster', 'hedgehog', 'otter', 'raccoon', 'dog', 'mole']);
export const NEW_ANIMAL_NEED = 10;

/** 是否第二批新居民（成就解锁制） */
export function isNewAnimal(a: Animal): boolean {
  return NEW_ANIMAL_IDS.has(a.id);
}

/** 该动物的解锁门槛（对应颜色照片张数） */
export function animalUnlockNeed(a: Animal): number {
  return isNewAnimal(a) ? NEW_ANIMAL_NEED : 1;
}

/** 传说隐藏伙伴：解锁「动物守护者」成就（集齐全部 20 只）后现身 */
export const KIRIN: Animal = {
  id: 'kirin',
  name: '金色小麒麟',
  emoji: '✨',
  img: '/animals/kirin.png',
  colorId: 'gold',
  personality: '传说中踏着金光而来的小麒麟，只有真正的动物守护者才能见到它。它出现的地方，连空气都会变成蜂蜜色。',
  unlocked: false,
  hidden: true,
};

/** 「北京行」大满贯限定伙伴：京城小雨燕 */
export const SWIFT: Animal = {
  id: 'swift',
  name: '京城小雨燕',
  emoji: '🏮',
  img: '/animals/swift.png',
  colorId: 'black',
  personality: '在红墙绿瓦间穿梭了几百年的小旅行者，翅膀上沾着琉璃金的光。集齐四页北京诗笺，它就愿意陪你一起散步。',
  unlocked: false,
  hidden: true,
};

/**
 * 相册「按颜色」每色一只代表形象（12 色 · 12 格）。
 * 挑选原则：形象辨识度高；red/yellow/black 保留原住民
 * （狐狸、小黄鸭、黑猫均绑定了成就装扮，不替换）。
 */
export const ALBUM_REPRESENTATIVES: Record<string, string> = {
  red: 'fox',
  orange: 'deer',
  yellow: 'duck',
  green: 'frog',
  cyan: 'lizard',
  blue: 'bird',
  purple: 'octopus',
  pink: 'flamingo',
  brown: 'hedgehog',
  black: 'cat',
  white: 'dog',
  gray: 'raccoon',
};

/** 某颜色在相册里的代表动物 */
export function albumRepresentative(colorId: string): Animal | undefined {
  const id = ALBUM_REPRESENTATIVES[colorId];
  return ANIMALS.find((a) => a.id === id);
}

/* 成就奖励的动物装扮（解锁后显示在对应伙伴的详情里） */
/**
 * 动物装扮。achievementId=成就解锁；eventThemeId=「北京行」主题完成解锁。
 */
export const OUTFITS: { animalId: string; achievementId?: string; eventThemeId?: number; name: string }[] = [
  { animalId: 'fox', achievementId: 'photos-10', name: '基础围巾' },
  { animalId: 'fox', achievementId: 'red-20', name: '探险家帽' },
  { animalId: 'bird', achievementId: 'blue-20', name: '飞行员眼镜' },
  { animalId: 'frog', achievementId: 'green-20', name: '荷叶帽' },
  { animalId: 'cat', achievementId: 'night-10', name: '夜光项圈' },
  /* 北京行主题装扮 */
  { animalId: 'bird', eventThemeId: 1, name: '京剧脸谱' },
  { animalId: 'fox', eventThemeId: 2, name: '旗头' },
  { animalId: 'hamster', eventThemeId: 3, name: '瓜皮帽' },
  { animalId: 'hedgehog', eventThemeId: 4, name: '糖葫芦围裙' },
];
