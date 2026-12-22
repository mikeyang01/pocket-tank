# Pocket Tanks — Dusk Duel

[English](README.md) | **简体中文**

回合制炮击对战网页游戏：6 种武器、可破坏地形、风力变化、3 档难度的单机人机，以及**无需维护服务器的双人实时联机**。

**在线试玩：<https://tank.joybit.fun>**

![黄昏战场上两辆坦克隔着山丘对峙，显示瞄准弹道和武器栏](docs/screenshot.jpg)

纯 HTML、CSS、JavaScript 和 Canvas 编写，不用框架，也不需要构建。

---

## 1. 玩法

- **瞄准**：在战场上拖动，调整角度和力度；也可以用方向键（左右调角度，上下调力度）。手机竖屏另有微调按钮。
- **选武器**：点击武器栏，或按 `1`–`6`。
- **开火**：点 `FIRE` 按钮，或按空格键。
- **和朋友对战**：点 `PLAY A FRIEND · LIVE`，再点 `CREATE A ROOM`，把链接或房间码发给对方。

| 武器 | 弹药 | 效果 |
|---|---|---|
| Shell | ∞ | 普通炮弹，稳定可靠 |
| Heavy | 4 | 爆炸范围和弹坑更大 |
| Cluster | 4 | 下落时分裂成 5 枚小炸弹 |
| Triple | 4 | 一次发射 3 发 |
| Digger | 3 | 先钻入地下再爆炸 |
| Nuke | 1 | 超大范围爆炸，伤害最多为满血的 80% |

---

## 2. 本地运行

```bash
npx wrangler dev
```

- 用浏览器打开终端里显示的地址（默认 `http://localhost:8787`）。
- **测试双人联机**：开两个标签页，一个创建房间，另一个打开房间链接或输入房间码。
- **只玩单机**：任何静态服务器都可以，例如 `python3 -m http.server 8000`，但这种方式没有 `/api/room` 联机接口。

---

## 3. 部署到 Cloudflare

不需要服务器，也不需要单独的数据库。

1. 把 [wrangler.toml](wrangler.toml) 里 `routes` 下的域名换成你自己的；如果只用免费的 `workers.dev` 地址，删掉 `routes` 即可。
2. 登录并部署：

```bash
npx wrangler login
npx wrangler deploy
```

前端和 `/api/room` 联机接口会一起上线到同一个域名，地址形如 `https://pocket-tanks.<你的子域名>.workers.dev`。

> **国内访问提示**：如果 `*.workers.dev` 直连不稳定，可以给该 Worker 绑定自己的域名。

---

## 4. 联机原理

- **房间**：创建房间时生成房间码，放在网址的 `#room=<CODE>` 里。
- **轮询**：双方浏览器定时请求 `GET /api/room/:id`，对手回合约 900 毫秒一次，其余时间约 2200 毫秒一次。
- **冲突处理**：每次写入（`PUT /api/room/:id`）都用 `prev` 带上自己看到的最新版本号。如果房间已经更新，服务器返回 `409`，避免覆盖对方更新的棋盘。
- **存储**：每个房间对应一个 Cloudflare Durable Object，只保存一份 JSON 快照，最后一次写入 24 小时后自动删除。
- **刷新**：对战中可以刷新页面后继续玩。房主请刷新原来的页面，用房间码或邀请链接重进会变成 2 号玩家。

游戏没有账号系统：拿到房间码的人都可以读取和修改该房间。

---

## 5. 地形生成

[game.js](game.js) 里的 `generateTerrain(seed, pX, eX)` 根据种子生成地图，所以双方看到的地形相同。

- **7 种地貌**：高耸孤峰、深渊峡谷、双峰或群峰、高地断崖、锯齿山脉、方山台地、火山盆地或狂野丘陵。
- **落差大**：地面高度在 `248` 到 `750` 之间，最大落差约 500 像素。
- **安全出生点**：坦克脚下的地面会被整平，避免开局炮口就贴着山壁。

---

## 6. 项目文件

| 文件 | 说明 |
|---|---|
| `index.html` | 页面结构、HUD、菜单和房间弹窗 |
| `style.css` | 界面样式，含横屏和竖屏布局 |
| `game.js` | 游戏引擎、物理、地形、人机对手和联机同步 |
| `worker.js` | Cloudflare Worker 和 `Room` Durable Object |
| `wrangler.toml` | Cloudflare 部署配置 |
| `.assetsignore` | 不对外部署的文件 |
