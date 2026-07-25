/** 新用户的示例照片（首次登录自动导入，前后端共用） */
export const DEMO_PHOTOS: {
  colorId: string;
  title: string;
  location: string;
  seed: number;
  date: string; // MM-DD
  time: string; // HH:mm
}[] = [
  { colorId: 'red', title: '巷口的草莓牛奶', location: '樱花巷 · 转角商店', seed: 11, date: '07-23', time: '09:24' },
  { colorId: 'blue', title: '晾衣绳上的蓝天', location: '老城区天台', seed: 22, date: '07-23', time: '10:02' },
  { colorId: 'yellow', title: '便利店的柠檬糖', location: '河堤路便利店', seed: 33, date: '07-23', time: '17:40' },
  { colorId: 'green', title: '公园长椅的苔痕', location: '森之公园', seed: 44, date: '07-22', time: '16:15' },
  { colorId: 'pink', title: '傍晚的粉色云', location: '跨河大桥', seed: 55, date: '07-22', time: '18:52' },
  { colorId: 'orange', title: '水果摊的蜜柑', location: '早市一条街', seed: 66, date: '07-22', time: '11:08' },
  { colorId: 'purple', title: '花店的绣球花', location: '白花屋花店', seed: 77, date: '07-21', time: '14:30' },
  { colorId: 'cyan', title: '汽水瓶的清凉', location: '昭和风喫茶店', seed: 88, date: '07-21', time: '12:47' },
  { colorId: 'red', title: '邮筒的红帽子', location: '邮局前街角', seed: 99, date: '07-21', time: '08:19' },
  { colorId: 'brown', title: '面包房的曲奇墙', location: '麦子面包房', seed: 110, date: '07-20', time: '15:33' },
  { colorId: 'blue', title: '泳池的瓷砖', location: '市民游泳馆', seed: 121, date: '07-20', time: '13:05' },
  { colorId: 'yellow', title: '校车路过的一瞬', location: '银杏小学门口', seed: 132, date: '07-20', time: '07:58' },
  { colorId: 'black', title: '屋檐下的黑猫影', location: '老城巷子', seed: 143, date: '07-19', time: '18:10' },
  { colorId: 'green', title: '雨后的青蛙雨伞', location: '河滨步道', seed: 154, date: '07-19', time: '16:44' },
  { colorId: 'pink', title: '奶奶的毛线团', location: '梧桐里弄', seed: 165, date: '07-19', time: '10:26' },
  { colorId: 'orange', title: '柿子熟了', location: '后院柿子树', seed: 176, date: '07-18', time: '09:12' },
  { colorId: 'purple', title: '夜市的霓虹招牌', location: '南门夜市', seed: 187, date: '07-18', time: '20:37' },
  { colorId: 'cyan', title: '自行车篮的薄荷色', location: '海岸单车径', seed: 198, date: '07-17', time: '08:55' },
  { colorId: 'white', title: '婚纱店的橱窗', location: '中央大街', seed: 209, date: '07-17', time: '11:41' },
  { colorId: 'gray', title: '阴天的水泥桥墩', location: '江边高架下', seed: 220, date: '07-16', time: '14:20' },
  { colorId: 'brown', title: '旧书店的书脊', location: '时光二手书店', seed: 242, date: '07-16', time: '16:02' },
  { colorId: 'red', title: '消防车路过的红', location: '中央大街', seed: 231, date: '07-15', time: '10:47' },
];

/** 12 标准色的 id → 名称/色号（与前端 src/data/colors.ts 保持一致，供后端播种使用） */
export const COLOR_INFO: Record<string, { name: string; hex: string }> = {
  red: { name: '樱桃红', hex: '#E5AFA8' },
  orange: { name: '蜜柑橙', hex: '#EDC9A2' },
  yellow: { name: '柠檬黄', hex: '#EDDFA8' },
  green: { name: '抹茶绿', hex: '#BFD6B2' },
  cyan: { name: '薄荷青', hex: '#AFD8CD' },
  blue: { name: '晴空蓝', hex: '#B2CCE2' },
  purple: { name: '葡萄紫', hex: '#C9BCDC' },
  pink: { name: '樱花粉', hex: '#EBC2D3' },
  brown: { name: '可可棕', hex: '#CFB99C' },
  black: { name: '墨黑', hex: '#8E8E96' },
  white: { name: '云朵白', hex: '#EDEAE0' },
  gray: { name: '烟灰', hex: '#C4C4C6' },
};

/** 社区示例帖子（首次打开社区时播种） */
export const DEMO_POSTS: {
  authorName: string;
  authorAvatar: string;
  text: string;
  colorId: string;
  seed: number;
  likes: number;
  comments: { authorName: string; authorAvatar: string; text: string }[];
}[] = [
  {
    authorName: '桃桃', authorAvatar: '🍑',
    text: '今天在天台发现了一整片被晒得发亮的晴空蓝，像汽水一样。',
    colorId: 'blue', seed: 301, likes: 128,
    comments: [
      { authorName: '阿澄', authorAvatar: '🍊', text: '这片蓝也太干净了吧！' },
      { authorName: '小鹿', authorAvatar: '🦌', text: '求定位，明天就去～' },
    ],
  },
  {
    authorName: '小满', authorAvatar: '🌾',
    text: '下班路上遇到的蜜柑橙晚霞，奖励给认真生活的自己。',
    colorId: 'orange', seed: 302, likes: 96,
    comments: [{ authorName: '薄荷', authorAvatar: '🌿', text: '被治愈到了 🧡' }],
  },
  {
    authorName: '阿澄', authorAvatar: '🍊',
    text: '花店门口的绣球开了，葡萄紫 +1 💜',
    colorId: 'purple', seed: 303, likes: 74,
    comments: [],
  },
  {
    authorName: '薄荷', authorAvatar: '🌿',
    text: '雨后散步，积水里倒映的樱桃红绿灯好可爱。',
    colorId: 'red', seed: 304, likes: 152,
    comments: [
      { authorName: '桃桃', authorAvatar: '🍑', text: '这个角度绝了' },
      { authorName: '小满', authorAvatar: '🌾', text: '雨天也有惊喜呀' },
    ],
  },
  {
    authorName: '桃桃', authorAvatar: '🍑',
    text: '抹茶色的苔藓地毯，想光着脚踩上去。',
    colorId: 'green', seed: 305, likes: 88,
    comments: [],
  },
];

/** 九宫格颜色挑战 */
export const BINGO_COLORS = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink', 'brown'];
export const BINGO_TARGET_LIKES = 20;
export const BINGO_REWARD_POINTS = 1000;

export interface BingoCell {
  colorId: string;
  photoId: number | null;
  note: string;
}

export const CAPTURE_LOCATIONS = [
  '樱花巷 · 转角商店',
  '老城区天台',
  '河堤路便利店',
  '森之公园',
  '跨河大桥',
  '早市一条街',
  '白花屋花店',
  '河滨步道',
];
