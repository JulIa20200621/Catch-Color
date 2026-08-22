# Color Catch 项目交接文档

> 写给下一位接手开发的 Agent：本文档包含项目全貌、数据库现状、所有"只有踩过坑才知道"的知识和标准操作流程。读完本文档即可无缝续作，无需再向用户确认历史决策。

---

## 1. 项目概述

**Color Catch** 是一款「颜色捕捉散步」App（移动端 390×844 手机框形态，桌面端居中展示）：
- 相机实时取景 → 抓帧识别主导颜色 → 收藏为「色彩日记」（带实拍图 + GPS 坐标 + 真实地名）
- 散步 GPS 轨迹记录，真实地图（高德瓦片）回放轨迹与拍摄点
- 云端相册（按颜色/按日期/画廊/地图四 Tab）、手帐日记（周日历）
- 伙伴系统：好友申请验证、6 位好友 ID 搜索、今日散步榜、**双人实时 PK 战场**
- 社区：发帖（可带图）、点赞、评论；九宫格颜色挑战活动（集赞兑奖）
- 我的：真实统计、色盘/动物按已捕捉颜色解锁、资料编辑、拍摄模式偏好

## 2. 技术栈与路径

| 层 | 技术 |
|---|---|
| 前端 | React 18 + TypeScript + Vite + Tailwind 3.4 + animal-island-ui（Card/Modal/Drawer/Tabs/Button/Input/Notification 等）+ Framer Motion + Lucide + Leaflet |
| 后端 | tRPC 11（`authedQuery` + `ctx.user` + zod）+ Hono + Drizzle ORM + MySQL |
| 认证 | Kimi OAuth（backend-building 技能内置 auth） |

- **项目根：`/mnt/agents/output/app`** —— 预览管线只认这个目录，不要移动
- 数据库连接：`.env` 的 `DATABASE_URL`
- **当前最新版本：`cb75fd9`**（website_version_manager，type=dynamic）

## 3. 目录结构

```
app/
├── api/                    # 后端 tRPC
│   ├── router.ts           # 注册：auth/photos/diaries/track/community/bingo/friends/prefs/battle
│   ├── battle-router.ts    # 双人实时 PK（状态机）
│   ├── friends-router.ts   # 好友（申请制、unionId 去重、statsOf 统计）
│   ├── community-router.ts # 社区（纯真实数据，无播种）
│   └── ...                 # photos/diaries/track/bingo/prefs/auth
├── db/schema.ts            # Drizzle schema（改动后手动 SQL 同步，见 §6）
├── contracts/demo-data.ts  # 前后端共享：BINGO_*、DemoPhoto 等
├── src/
│   ├── pages/              # CameraPage / AlbumPage / DiaryPage / PartnerPage / ProfilePage / LoginPage
│   ├── components/         # MapPanel / BattleArena / PhotoDetail / BingoActivity / CollageMaker / PhotoThumb / PhotoArt ...
│   ├── hooks/              # useCamera / useWalkTrack / usePhotos / useAuth
│   ├── lib/                # colorMatch / geo / composite / imageFile
│   └── data/               # colors / photos（类型）/ friends（MOODS）
└── dist/                   # 构建产物（vite build + esbuild api/boot.ts → boot.js）
```

## 4. 数据库表现状（共 12 张）

| 表 | 说明与关键列 |
|---|---|
| `users` | Kimi 用户。`shootMode`(ask/single/multi 拍摄模式偏好)、`friendCode`(6 位数字唯一，ensureFriendCode 懒分配)、`unionId`（**存在同 unionId 重复行，查询必须去重**） |
| `photos` | 云端相册。`image` mediumtext（dataURL，4MB 上限）、`lat/lng` double、`location`（**约定：`未记录位置`=无真实地名，前端不显示 📍；`拼接工坊`=拼接图**）、`takenAt` |
| `diaries` | 手帐，unique(userId, date) |
| `track_points` | GPS 轨迹点（lat/lng/takenAt），仅相机页开着时记录 |
| `posts` | 社区帖。`authorName/authorAvatar` 作者快照、`baseLikes`（总赞=baseLikes+likes 行数） |
| `comments` / `likes` | likes 有 unique(postId, userId) |
| `bingos` | 九宫格。`cells` JSON 9 格、status(draft/published)、likes、rewardClaimed |
| `friendships` | 双向行，unique(userId, friendId) |
| `friend_requests` | 申请制加好友，pending/accepted/rejected，反向申请自动互认 |
| `battles` | **旧即时比分表，已弃用**（friends.pk 端点也在，前端不再调用；可清理） |
| `pk_battles` | **双人实时 PK**：userA/userB、status(pending/active/finished/declined)、startedAt/endedAt、结束快照 aPhotos/bPhotos/aColors/bColors/durationSec/winnerId（平局 null） |

## 5. 核心实现要点

### 颜色识别（src/lib/colorMatch.ts）
- `captureVideoFrame(video, zoom)`：先按 zoom 中心裁切再缩 480px，JPEG 0.72
- 主导色 = 饱和度加权色相直方图（36 桶，s≥0.22 且 0.1<l<0.9 入桶）；饱和像素 <8% 走整体平均消色
- 白色阈值已放宽（现实无纯白）：`s<0.16: l>0.68→white`；补充 `s<0.3 && l>0.75→white`
- `npm test`（vitest）13 个真实场景测试全过，改算法后必须跑

### 地图（src/components/MapPanel.tsx + src/lib/geo.ts）
- **高德瓦片** `webrd0{s}.is.autonavi.com/...style=8`（OSM 在国内加载失败，已弃用）
- **必须 `wgs84ToGcj02()` 转换** GPS 坐标再画（高德是 GCJ-02 火星坐标系，不转偏几百米）
- 滚动冲突：地图默认锁定（遮罩 z-1001「点一下就能拖动缩放」），点击解锁后可拖动/捏合缩放，「🔒 锁定地图」恢复
- 逆地理 `reverseGeocode()`：Nominatim（6s 超时）→ BigDataCloud 备用，带缓存；全失败返回 null → location 标「未记录位置」，**绝不乱标假地名**
- 无数据日保留装饰 SVG 空态

### 双人实时 PK（api/battle-router.ts + src/components/BattleArena.tsx + PartnerPage.tsx）
- 流程：好友卡 PK → invite(pending) → 对方应战(active，**此刻双方同时开跑**) → 双人战场 → 任一方 finish → 战绩卡（先比张数、平手比色数、再平平局）
- 无 WebSocket：**轮询同步** —— PartnerPage `battle.current` 8s（active 自动进战场，dismissed 不再自动弹），BattleArena `battle.state` 5s
- state：active 实时算（startedAt 之后的 photos/track_points），finished 走快照区间；轨迹超 600 点均匀抽样
- **战绩卡 overlay 必须 z-[1100]**（Leaflet pane z-400~700 会冒出父级 stacking context 盖住低 z 元素，已踩过）

### 其他
- 数码变焦：预览 CSS scale + 拍照同比例中心裁切（ZOOMS 1x/1.5x/2.2x）
- 贴纸手势：PhotoDetail 内 StickerView，Pointer Events 双指针（捏合缩放旋转/单指拖/轻点选中）
- 真实导出：lib/composite.ts 合成 1080px JPEG → 下载本地 / photos.create 存相册 / community.create 发社区
- 多选删除：AlbumPage selectMode + photos.removeMany（inArray + userId 限制）；选择按钮在各 Tab 内容区顶部，切地图 Tab 自动退出
- 手帐周日历：一行 7 天（周一开头）+ 月份下拉（近 14 个月）+ 周箭头
- Tabs 顶部空白修复：index.css `.tabs-nowrap [class*='tabList'] { padding: 6px !important }`（组件默认 16px×2 显空）
- 头像约定：动物 PNG 一律 `object-contain`（不裁切），照片才用 `object-cover`
- 好友申请 UI 在「添加好友」弹窗内 + 好友 Tab 顶部提示卡；PK 挑战卡在好友 Tab 顶部

## 6. 血泪坑（务必遵守）

1. **drizzle-kit push 不可靠**：会对 diaries 重复加 PK 报错。schema 改动后一律**手动 SQL**：
   ```bash
   node --input-type=module -e "
   import { readFileSync } from 'fs';
   import mysql from 'mysql2/promise';
   const url = readFileSync('.env','utf8').match(/DATABASE_URL=(.+)/)[1].trim();
   const conn = await mysql.createConnection(url);
   await conn.query('CREATE TABLE IF NOT EXISTS ...');  // 或 ALTER TABLE
   await conn.end();"
   ```
2. **rollup 偶发 ENOENT 写 dist**：`rm -rf dist && npm run build` 重建即可
3. **旧版本快照会复活演示数据**：后端播种代码虽已删、DB 已清，但必须**反复提醒用户打开最新版本卡片**，不要用旧快照
4. **Leaflet z-index 陷阱**：pane z-400~700，父容器 relative+z-auto 不创建 stacking context → 任何盖在地图上的弹层/遮罩用 z-[1100]
5. **高德=GCJ-02，GPS=WGS-84**：坐标转换忘记做会偏几百米
6. **users 同 unionId 重复行**：friends-router 的 overview 已按 unionId 去重，新写查询记得同样处理
7. **Drizzle 模式**：serial PK；FK 用 `bigint({mode:'number',unsigned:true})`；insert 后 `Number(ret.insertId)` 拿 id
8. Playwright 冒烟：在 ipython 环境必须用 **async API**（sync 报错）；httpBatchLink 响应格式 `[{result:{data:{json:...}}}]`；route 拦截 `**/api/trpc/**` 按 procedure 名分发 mock 即可未登录渲染任何页面

## 7. 标准操作流程（每次改完代码必须走完）

```bash
cd /mnt/agents/output/app
npm run check                                # tsc -b，必须零错误
rm -rf dist && npm run build                 # 构建
kill $(lsof -t -i :3000) 2>/dev/null; sleep 2
NODE_ENV=production nohup node dist/boot.js > /tmp/smoke.log 2>&1 &
# playwright 冒烟（mock tRPC → 截图验证关键页面）
# 最后：website_version_manager build_version，type=dynamic，project_dir=/mnt/agents/output/app
# message ≤6 个字（版本卡标题），并提醒用户打开最新版本卡片
```

## 8. 版本历史（近期）

| 版本 | 内容 |
|---|---|
| 09f2d7e | 颜色识别重写（主导色）＋地图数据真实化＋色盘解锁制 |
| 907f3cc | 好友 ID 搜索＋清假数据＋发帖传图 |
| 3ed57e5 | 二轮清假人＋排行榜净化＋删假状态栏 |
| 90b18ef | 好友验证＋Leaflet 地图＋周日历＋手势贴纸＋真实导出＋多选删除＋真变焦 |
| **cb75fd9** | 真实地名（逆地理双源）＋高德瓦片/GCJ-02＋双人实时 PK 战场＋Tabs 顶格 |

## 9. Backlog（用户提过但还没做）

- **M4 PWA**：离线缓存、安装到桌面
- **M5 多人 PK**：3-5 人颜色大乱斗（PartnerPage「多人 PK」按钮目前是会员占位弹窗）
- **本周颜色之路**：MapPanel 顶部卡目前标「示例」，待做真实全城热力分析
- **PK 历史战绩列表**：pk_battles 的 finished 数据已落库，前端无展示入口
- **清理**：旧 `battles` 表与 `friends.pk` 端点已弃用未删
- **照片存储升级**：image 目前存 MySQL mediumtext（4MB 上限），长远应上对象存储
- **轨迹覆盖**：useWalkTrack 只在相机页激活，离开相机页不记录（如用户反馈再改）

## 10. 给新 Agent 的开场建议

用户会带着新需求来。先读本文档建立全貌，需要细节再读对应源码。改代码严格走 §7 流程，schema 变更走 §6.1 手动 SQL。版本存好后务必提醒用户：**打开最新版本卡片**（旧快照不含新功能）。
