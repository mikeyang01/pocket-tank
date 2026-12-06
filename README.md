# Pocket Tanks — Dusk Duel

回合制炮击对战网页游戏：6 种武器、可破坏地形、风力系统、单机人机与 **0 运维双人实时联机**。

---

## 1. 本地试玩

在项目根目录执行：

```bash
npx wrangler dev
```

- 启动后浏览器打开终端提示的本地地址（默认 `http://localhost:8787`）。
- **测双人实时联机**：开两个浏览器标签页，一侧点 `PLAY A FRIEND · LIVE -> CREATE A ROOM`，另一侧打开生成的房间链接或输入房间码即可实时对战。
- **仅看单机 / 地形**：也可以直接用 `python3 -m http.server 8000` 打开 `http://localhost:8000`（纯静态方式不包含 `/api/room` 实时房间接口）。

---

## 2. 0 运维公网部署（Cloudflare）

项目已配置好 [wrangler.toml](wrangler.toml) 与 [worker.js](worker.js)，无需购买服务器，也**不需要单独搭建数据库**：

```bash
# 1. 登录 Cloudflare（首次会打开浏览器授权）
npx wrangler login

# 2. 一键部署（静态前端 + /api/room 联机接口同域上线）
npx wrangler deploy
```

部署完成后会生成公网链接（形如 `https://pocket-tanks.<你的子域名>.workers.dev`），直接发到微信或手机浏览器即可开玩。

> **国内访问提示**：如果 `*.workers.dev` 直连不稳定，在 Cloudflare 控制台给该 Worker 绑定一个自己的域名即可稳定访问。

---

## 3. 架构说明：为什么不需要数据库 / 为什么选 Cloudflare

### 联机原理（房间 ID + 实时轮询 + 乐观锁）
- 创建房间时生成唯一房间码（URL 带 `#room=<CODE>`），静态前端和后端接口同域运行。
- 双方浏览器定时轮询 `GET /api/room/:id`（对手回合约 `900ms` 一次，其余 `2200ms` 一次），只拉取最新版本号 `v` 与棋盘快照。
- 写入采用乐观锁（`PUT /api/room/:id` 携带 `prev` 版本号，冲突返回 `409`），防止双端同时操作互相覆盖。

### 存储方式：Cloudflare Durable Objects（不是 Firebase）
- [worker.js](worker.js) 使用 **Cloudflare Workers + Durable Objects（内置 SQLite）**。
- 每个房间对应一个独立实例，仅保存一份最新 JSON 状态，无需手动建库、建表或维护连接池；房间在最后一次写入 **24 小时后自动销毁**（`alarm()`），个人与朋友联机在免费额度内即可稳定运行。
- **不选 Firebase 的原因**：Firebase 属于 Google 服务，国内网络直连不稳定，且需要额外配置项目、密钥和安全规则；Cloudflare 方案前后端同域、一条命令部署，更接近真正 0 运维。

---

## 4. 地形生成特性

[game.js](game.js) 中的 `generateTerrain(seed, pX, eX)` 基于确定性伪随机种子生成，确保双端联机和链接回放地形完全一致：

- **7 种随机地貌**：高耸孤峰、深渊峡谷、双峰/群峰、高地断崖、锯齿山脉、方山台地、火山盆地/狂野丘陵。
- **高落差起伏**：地形高度覆盖 `248..750`（最大落差约 `500px`），每次随机波浪频率、局部山包/深沟以及双方出生水平位置。
- **安全站位保护**：仅平整坦克脚下紧凑区域，保证双方始终位于上下 HUD 之间且炮口不被贴脸地形遮挡。

---

## 5. 主要文件

| 文件 | 说明 |
|---|---|
| `index.html` | 页面结构、HUD、菜单与联机房间弹窗 |
| `style.css` | 界面样式与桌面/移动端适配 |
| `game.js` | 游戏主引擎、物理弹道、地形生成、AI 与联机轮询逻辑 |
| `worker.js` | Cloudflare Worker 入口与 `Room` Durable Object 联机中转服务 |
| `wrangler.toml` | Cloudflare Workers 静态资源与 Durable Object 绑定配置 |
| `.assetsignore` | 部署时排除非前端静态文件（含本 `README.md`） |
