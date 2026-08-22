<div align="center">

# 拾色 · Color Catch

**红墙绿瓦是底色，人间烟火是亮色。你只管走走停停，剩下的，交给颜色。**

[![Horizon 2026](https://img.shields.io/badge/Horizon%202026-%E6%9C%80%E4%BD%B3%E4%BA%A7%E5%93%81%E5%A5%96-gold?style=flat-square)](https://xhslink.cn/o/9bgLC8FPTww) [![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square\&logo=react\&logoColor=white)](https://react.dev) [![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square\&logo=typescript\&logoColor=white)](https://www.typescriptlang.org) [![Vite](https://img.shields.io/badge/Vite-7-646cff?style=flat-square\&logo=vite\&logoColor=white)](https://vite.dev) [![License](https://img.shields.io/badge/License-%E5%AD%A6%E4%B9%A0%E4%BA%A4%E6%B5%81-green?style=flat-square)](#license)

一款通过颜色探索和小动物收集，引导你进行城市漫步与情绪记录的轻量化生活陪伴 App。

用镜头捕捉每日主题色，逐步形成专属色盘、动物伙伴和散步轨迹。

</div>

---

## 🏆 Horizon 2026 北京站 · 最佳产品奖

本项目由 **云航沐言** 团队在 **Horizon 2026 北京站黑客松**上打造，经过路演角逐，最终荣获 **最佳产品奖**。

- 🎬 主办方获奖项目介绍：[小红书 · Horizon 2026 获奖项目](https://xhslink.cn/o/9bgLC8FPTww)
- ✍️ 团队参赛文章：[夏天属于黑客松 —— 微信公众号 · Better Cloud](https://mp.weixin.qq.com/s/yMmWaGR5XB9AeMibkzGANw)

> 此程落幕，星光璀璨，愿更好。Keep pursuing better.

## ✨ 功能特性

**核心循环**：出门散步 → 拍颜色（追今日幸运色）→ 傍晚凝结彩团 → 喂养动物（亲密度、阶段成长）→ 分享彩团卡 / 赠送好友 → 解锁成就与新伙伴 → 明天再来。

| 模块                 | 说明                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------ |
| 📷 **相机**          | 竖版 9:16 全屏取景，单色 / 多色两种拍摄模式；从实拍帧智能提取主导色，匹配到 12 色体系（樱桃红、蜜柑橙、柠檬黄、抹茶绿……）；天空识别、1x/2x 变焦校准 |
| 🖼️ **拍立得**        | 拍摄后生成拍立得卡片，可添加来源标签（天空 / 植物 / 食物饮品 / 建筑街道 / 小物）                                       |
| 🗂️ **相册**         | 按颜色、按时间（日记流）、按地图三种视图；高德瓦片 + GCJ-02 坐标转换，照片按拍摄位置落点；近 7 天全城色彩热力图                       |
| 🦊 **动物伙伴**        | 22 只动物伙伴（基础 20 只 + 2 只隐藏限定），拍到即点亮；装扮系统；亲密度三阶段成长                                      |
| 🔮 **彩团**          | 一天的颜色聚合成一颗渐变彩团，诗意自动命名；每日幸运色、幸运彩团（喂养效果 ×2）；彩团册收藏与来源洞察                                 |
| 🎖️ **成就**         | 35 枚徽章，五组四档稀有度，拍照 / PK / 喂养 / 点赞等结算点实时解锁                                             |
| 🤝 **社交**          | 好友码添加、双人 PK（实时轨迹 + 比分秒表 + 战绩卡）、社区信息流（照片帖 + 彩团卡帖）                                     |
| 🏮 **北京行 · 红墙绿瓦间** | 常驻地域活动：四页诗笺主题色收集、14 种主题风物标记、限定装扮与隐藏伙伴「京城小雨燕」                                         |

产品详细设计见 [docs/Color-Catch-产品介绍.md](docs/Color-Catch-产品介绍.md)，开发计划与交接文档也在 `docs/` 目录。

## 🛠️ 技术栈

| 层         | 技术                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------ |
| 前端        | React 19 + TypeScript + Vite 7 + Tailwind CSS 3 + [animal-island-ui](https://www.npmjs.com/package/animal-island-ui) 组件库 |
| 地图        | Leaflet（高德瓦片 + GCJ-02 坐标转换）                                                                                              |
| 后端        | tRPC 11 + Hono + Node.js                                                                                                 |
| ORM / 数据库 | Drizzle ORM + MySQL                                                                                                      |
| 认证        | 邮箱验证码登录（scrypt 密码哈希 + Session Cookie）                                                                                    |
| 测试        | Vitest                                                                                                                   |
| 部署        | Docker                                                                                                                   |

## 📁 项目结构

```
├── api/            # 后端 tRPC 路由与 Hono 服务（boot.ts 为入口）
│   ├── *-router.ts # 各业务模块路由（auth / photos / ball / battle…）
│   ├── lib/        # 认证、会话、邮件、环境等基础设施
│   └── queries/    # 数据库查询
├── src/            # 前端 React 应用
│   ├── pages/      # 页面（相机 / 相册 / 日记 / 伙伴 / 个人中心…）
│   ├── components/ # UI 组件
│   ├── hooks/      # 自定义 hooks
│   └── providers/  # 全局 Provider
├── db/             # Drizzle schema 与迁移
├── contracts/      # 前后端共享类型契约
├── docs/           # 产品文档（介绍 / 开发计划 / 交接文档）
└── public/         # 静态资源（动物插画 / PWA manifest）
```

## 🚀 快速开始

### 环境要求

- Node.js ≥ 20
- MySQL 8

### 安装与配置

```bash
npm install                # 安装依赖
cp .env.example .env       # 复制环境变量模板并填入配置
```

主要变量：`APP_SECRET`（JWT 签名密钥）、`DATABASE_URL`（MySQL 连接串）、SMTP 邮件配置（用于验证码登录）。

### 数据库

```bash
npm run db:push            # 将 db/schema.ts 推送到数据库
```

### 开发与构建

```bash
npm run dev                # 启动开发服务器（http://localhost:3000）
npm run build              # 构建前端（vite build）+ 后端（esbuild 打包 api/boot.ts）
npm start                  # 生产模式运行 dist/boot.js
```

### 常用脚本

| 命令                    | 说明               |
| --------------------- | ---------------- |
| `npm run dev`         | 开发服务器            |
| `npm run build`       | 构建前端与后端          |
| `npm run start`       | 生产模式启动           |
| `npm run lint`        | ESLint 检查        |
| `npm run check`       | TypeScript 类型检查  |
| `npm run test`        | Vitest 单元测试      |
| `npm run db:generate` | 生成 Drizzle 迁移文件  |
| `npm run db:migrate`  | 执行迁移             |
| `npm run db:push`     | 直接推送 schema 到数据库 |

### Docker 部署

镜像构建时需要一份 `production.env`（该文件不入库）：

```bash
cp .env.example production.env   # 填入生产环境配置
docker build -t color-catch .
docker run -d --name color-catch -p 3000:3000 color-catch
```

## 👥 云航沐言团队

*排名不分先后*

| 成员      | 昵称     | 分工                       |
| ------- | ------ | ------------------------ |
| 吴丹      | Seiya  | 原型构建 + 设计 + 策划 + 美术      |
| 魏雨嫣     | Julia  | 前后端 + 产品验证 + GitHub 仓库管理 |
| 罗其立     | Bokily | 运维协助 + 设计 + 宣传           |
| 杜匀程（队长） | Tuanzi | 全栈 + 运维 + 移动端适配 + 项目后期整理 |

欢迎关注团队微信公众号：**Better Cloud**

## 📄 License

本项目仅供学习交流使用，未经团队许可请勿用于商业用途。
