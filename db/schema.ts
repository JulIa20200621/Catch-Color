import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  timestamp,
  bigint,
  int,
  unique,
  double,
  mediumtext,
  boolean,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  /** 旧 Kimi OAuth 标识，email 登录后可为空 */
  unionId: varchar("unionId", { length: 255 }).unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }).unique(),
  /** scrypt 哈希密码（saltHex:hashHex） */
  passwordHash: varchar("passwordHash", { length: 255 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
  /** 拍摄模式偏好：ask=每次都问 / single=一个颜色拍多张 / multi=收集不同颜色 */
  shootMode: varchar("shootMode", { length: 16 }).default("ask").notNull(),
  /** 是否在伙伴页展示「也在散步的人」板块 */
  showWalkers: boolean("showWalkers").default(true).notNull(),
  /** 排行榜默认展示类别：friends=好友榜 / global=全服榜 */
  defaultRanking: varchar("defaultRanking", { length: 8 }).default("global").notNull(),
  /** 好友 ID（6 位数字，唯一，用于搜索添加好友），首次访问时分配 */
  friendCode: varchar("friendCode", { length: 8 }).unique(),
  /* ---------- 个人主页隐私设置（控制他人查看我的主页时可见的内容） ---------- */
  /** 主页是否展示统计数据（今日色/累计色/照片数/连续天数） */
  profileShowStats: boolean("profileShowStats").default(true).notNull(),
  /** 主页是否展示已解锁色盘 */
  profileShowPalette: boolean("profileShowPalette").default(true).notNull(),
  /** 主页是否展示近期照片（最近 9 张） */
  profileShowPhotos: boolean("profileShowPhotos").default(true).notNull(),
  /** 主页是否展示近期心情 */
  profileShowMood: boolean("profileShowMood").default(false).notNull(),
  /** 是否出现在别人的「也在散步的人」候选人列表中（隐私控制） */
  showInWalkers: boolean("showInWalkers").default(true).notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** 用户捕捉的颜色照片 */
export const photos = mysqlTable("photos", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  colorId: varchar("colorId", { length: 16 }).notNull(),
  colorName: varchar("colorName", { length: 32 }).notNull(),
  colorHex: varchar("colorHex", { length: 16 }).notNull(),
  title: varchar("title", { length: 128 }).notNull(),
  location: varchar("location", { length: 128 }).default("").notNull(),
  seed: int("seed").default(0).notNull(),
  /** 实拍照片的压缩 JPEG data URL（无 S3 时的过渡方案）；示例数据为空 */
  image: mediumtext("image"),
  /** 拍摄点经纬度（示例数据为空） */
  lat: double("lat"),
  lng: double("lng"),
  /** 是否「天空的颜色」（纯色天空：天蓝/日落橙，隐藏成就「抬头看看」用） */
  isSky: int("isSky").default(0).notNull(),
  /** 颜色来源标签（拍照后手动选择，可选）：sky|plant|food|building|object|other */
  sourceTag: varchar("sourceTag", { length: 16 }),
  /** 「北京行」主题物标记（手动，可选），如 tanghulu */
  beijingObject: varchar("beijingObject", { length: 24 }),
  takenAt: timestamp("takenAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  /**
   * 软删除时间（回收站机制）：
   * - NULL = 正常可见
   * - 非 NULL = 已进入回收站，相册/日记不再显示
   * 回收站可见且可恢复的条件：deletedAt 非空 + purgedAt 为空 + deletedAt 在 7 天内
   */
  deletedAt: timestamp("deletedAt"),
  /**
   * 用户主动「清空回收站」的时间；为 NULL 表示未清空。
   * 与 7 天过期一样：用户端不再显示、不可恢复，但数据保留备案（永不物理删除）。
   */
  purgedAt: timestamp("purgedAt"),
});

export type Photo = typeof photos.$inferSelect;
export type InsertPhoto = typeof photos.$inferInsert;

/** 日记手帐（一人一天一篇，含心情档位） */
export const diaries = mysqlTable(
  "diaries",
  {
    id: serial("id").primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    date: varchar("date", { length: 10 }).notNull(), // YYYY-MM-DD
    mood: int("mood").default(2).notNull(),
    text: text("text"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [unique().on(table.userId, table.date)],
);

export type Diary = typeof diaries.$inferSelect;
export type InsertDiary = typeof diaries.$inferInsert;

/** 散步 GPS 轨迹点 */
export const trackPoints = mysqlTable("track_points", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  lat: double("lat").notNull(),
  lng: double("lng").notNull(),
  takenAt: timestamp("takenAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TrackPoint = typeof trackPoints.$inferSelect;
export type InsertTrackPoint = typeof trackPoints.$inferInsert;

/** 社区帖子 */
export const posts = mysqlTable("posts", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  /** 发布时的作者快照（示例帖子用此展示不同伙伴） */
  authorName: varchar("authorName", { length: 64 }).notNull(),
  authorAvatar: varchar("authorAvatar", { length: 16 }), // emoji，真人可空
  colorId: varchar("colorId", { length: 16 }).notNull(),
  text: varchar("text", { length: 500 }).notNull(),
  seed: int("seed").default(0).notNull(),
  image: mediumtext("image"),
  /** 彩团卡帖子：彩团快照 JSON {name, colors, dominant, lucky, day}；普通帖子为空 */
  ballData: text("ballData"),
  /** 初始赞数（示例帖子用），总赞数 = baseLikes + likes 表行数 */
  baseLikes: int("baseLikes").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Post = typeof posts.$inferSelect;

/** 评论 */
export const comments = mysqlTable("comments", {
  id: serial("id").primaryKey(),
  postId: bigint("postId", { mode: "number", unsigned: true }).notNull(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  authorName: varchar("authorName", { length: 64 }).notNull(),
  authorAvatar: varchar("authorAvatar", { length: 16 }),
  text: varchar("text", { length: 300 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Comment = typeof comments.$inferSelect;

/** 点赞（一人一帖一次） */
export const likes = mysqlTable(
  "likes",
  {
    id: serial("id").primaryKey(),
    postId: bigint("postId", { mode: "number", unsigned: true }).notNull(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [unique().on(table.postId, table.userId)],
);

export type Like = typeof likes.$inferSelect;

/** 九宫格颜色挑战 */
export const bingos = mysqlTable("bingos", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  /** 9 格 JSON：[{ colorId, photoId: number | null, note: string }] */
  cells: mediumtext("cells").notNull(),
  status: varchar("status", { length: 16 }).default("draft").notNull(), // draft | published
  likes: int("likes").default(0).notNull(),
  rewardClaimed: int("rewardClaimed").default(0).notNull(), // 0/1
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type Bingo = typeof bingos.$inferSelect;

/** 好友关系 */
export const friendships = mysqlTable(
  "friendships",
  {
    id: serial("id").primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    friendId: bigint("friendId", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [unique().on(table.userId, table.friendId)],
);

export type Friendship = typeof friendships.$inferSelect;

/** 好友申请（需对方验证通过才成为好友） */
export const friendRequests = mysqlTable(
  "friend_requests",
  {
    id: serial("id").primaryKey(),
    fromUserId: bigint("fromUserId", { mode: "number", unsigned: true }).notNull(),
    toUserId: bigint("toUserId", { mode: "number", unsigned: true }).notNull(),
    status: varchar("status", { length: 16 }).default("pending").notNull(), // pending | accepted | rejected
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [unique().on(table.fromUserId, table.toUserId)],
);

export type FriendRequest = typeof friendRequests.$inferSelect;

/** PK 对战记录 */
export const battles = mysqlTable("battles", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  friendId: bigint("friendId", { mode: "number", unsigned: true }).notNull(),
  type: varchar("type", { length: 16 }).notNull(), // photos | colors
  myScore: int("myScore").notNull(),
  friendScore: int("friendScore").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Battle = typeof battles.$inferSelect;

/** 双人实时 PK：一起开始 → 双人地图记录照片与路径 → 手动结束记战绩 */
export const pkBattles = mysqlTable("pk_battles", {
  id: serial("id").primaryKey(),
  /** 发起者 */
  userA: bigint("userA", { mode: "number", unsigned: true }).notNull(),
  /** 应战者 */
  userB: bigint("userB", { mode: "number", unsigned: true }).notNull(),
  /** pending | active | finished | declined */
  status: varchar("status", { length: 16 }).default("pending").notNull(),
  startedAt: timestamp("startedAt"),
  endedAt: timestamp("endedAt"),
  /** 结束时的统计快照 */
  aPhotos: int("aPhotos"),
  bPhotos: int("bPhotos"),
  aColors: int("aColors"),
  bColors: int("bColors"),
  durationSec: int("durationSec"),
  /** 胜者用户 id；平局为 null */
  winnerId: bigint("winnerId", { mode: "number", unsigned: true }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PkBattle = typeof pkBattles.$inferSelect;

/** 用户已解锁的成就 */
export const userAchievements = mysqlTable(
  "user_achievements",
  {
    id: serial("id").primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    achievementId: varchar("achievementId", { length: 40 }).notNull(),
    unlockedAt: timestamp("unlockedAt").defaultNow().notNull(),
  },
  (t) => [unique().on(t.userId, t.achievementId)],
);

export type UserAchievement = typeof userAchievements.$inferSelect;

/** 彩团：一天散步的颜色凝结成的渐变色球（可喂养动物/赠送好友） */
export const colorBalls = mysqlTable("color_balls", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  /** 生成日期 YYYY-MM-DD（北京时间） */
  day: varchar("day", { length: 10 }).notNull(),
  /** 诗意命名，如「樱桃红与晴空蓝」 */
  name: varchar("name", { length: 48 }).notNull(),
  /** 颜色构成 JSON：[{ colorId, weight }]，weight 为占比 0-1，按降序 */
  colors: text("colors").notNull(),
  /** 主导色 colorId（同色加成判定用） */
  dominant: varchar("dominant", { length: 16 }).notNull(),
  /** walk=散步凝结 | gift=好友赠送 */
  source: varchar("source", { length: 8 }).default("walk").notNull(),
  /** source=gift 时的赠送者用户 id */
  fromUserId: bigint("fromUserId", { mode: "number", unsigned: true }),
  /** 赠送者昵称快照 */
  fromName: varchar("fromName", { length: 64 }),
  /** 幸运彩团（当日幸运色任务完成后凝结）：喂养效果 ×2 */
  lucky: int("lucky").default(0).notNull(),
  /** 已喂给哪只动物（animalId）；null=未喂养 */
  fedAnimalId: varchar("fedAnimalId", { length: 24 }),
  fedAt: timestamp("fedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ColorBall = typeof colorBalls.$inferSelect;

/** 动物养成状态：亲密度与成长阶段 */
export const animalStates = mysqlTable(
  "animal_states",
  {
    id: serial("id").primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    animalId: varchar("animalId", { length: 24 }).notNull(),
    /** 亲密值（喂养累计），阶段由它推导 */
    intimacy: int("intimacy").default(0).notNull(),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [unique().on(t.userId, t.animalId)],
);

export type AnimalState = typeof animalStates.$inferSelect;

/** 「北京行」活动：每用户每主题一行进度 */
export const beijingProgress = mysqlTable(
  "beijing_progress",
  {
    id: serial("id").primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    /** 主题 1-4 */
    themeId: int("themeId").notNull(),
    /** 已收集主题色 key JSON 数组 */
    colors: text("colors").notNull(),
    /** 已收集主题物 key JSON 数组 */
    objects: text("objects").notNull(),
    /** 主题色是否集齐 */
    done: int("done").default(0).notNull(),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [unique().on(t.userId, t.themeId)],
);

export type BeijingProgress = typeof beijingProgress.$inferSelect;

/** 「北京行」活动徽章 */
export const beijingBadges = mysqlTable(
  "beijing_badges",
  {
    id: serial("id").primaryKey(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    badgeId: varchar("badgeId", { length: 24 }).notNull(),
    unlockedAt: timestamp("unlockedAt").defaultNow().notNull(),
  },
  (t) => [unique().on(t.userId, t.badgeId)],
);

export type BeijingBadgeRow = typeof beijingBadges.$inferSelect;

/** 邮箱验证码（注册 / 验证码登录） */
export const verificationCodes = mysqlTable("verification_codes", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  code: varchar("code", { length: 6 }).notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  consumed: int("consumed").default(0).notNull(),
  consumedAt: timestamp("consumedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type VerificationCode = typeof verificationCodes.$inferSelect;
