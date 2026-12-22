# Pocket Tanks — Dusk Duel

**English** | [简体中文](README.zh-CN.md)

A turn-based artillery duel that runs in the browser: 6 weapons, destructible terrain, shifting wind, a CPU opponent with 3 skill levels, and **live two-player matches with no server to look after**.

**Play it now: <https://tank.joybit.fun>**

![Two tanks facing off across a hill at dusk, with the aiming arc and weapon bar](docs/screenshot.jpg)

Plain HTML, CSS, JavaScript and Canvas. No framework and no build step.

---

## 1. How to play

- **Aim:** drag on the field to set angle and power, or use the arrow keys (left/right for angle, up/down for power). Portrait phones also get fine-aim buttons.
- **Pick a weapon:** tap one in the arsenal, or press `1`–`6`.
- **Fire:** press the `FIRE` button or `Space`.
- **Play a friend:** choose `PLAY A FRIEND · LIVE`, then `CREATE A ROOM`, and send the link or room code to your rival.

| Weapon | Ammo | What it does |
|---|---|---|
| Shell | ∞ | Reliable, no frills |
| Heavy | 4 | Bigger blast and crater |
| Cluster | 4 | Splits into five bomblets on the way down |
| Triple | 4 | Fires three rounds at once |
| Digger | 3 | Bores into the ground, then explodes |
| Nuke | 1 | Huge blast, capped at 80% of a full health bar |

---

## 2. Run it locally

```bash
npx wrangler dev
```

- Open the address shown in the terminal (`http://localhost:8787` by default).
- **To test a live match**, open two browser tabs. Create a room in one, then open the room link or enter the code in the other.
- **For single player only**, any static server works, for example `python3 -m http.server 8000`. The `/api/room` endpoint is not available that way.

---

## 3. Deploy to Cloudflare

You don't need a server or a separate database.

1. In [wrangler.toml](wrangler.toml), replace the domains under `routes` with your own, or delete `routes` to use only the free `workers.dev` address.
2. Log in and deploy:

```bash
npx wrangler login
npx wrangler deploy
```

The front end and the `/api/room` endpoint go live together on the same domain, at an address like `https://pocket-tanks.<your-subdomain>.workers.dev`.

---

## 4. How live matches work

- **Rooms:** creating a room generates a code, which goes in the URL as `#room=<CODE>`.
- **Polling:** each browser polls `GET /api/room/:id`, about every 900 ms on the rival's turn and every 2200 ms otherwise.
- **Conflict handling:** each write (`PUT /api/room/:id`) carries the last version it saw in `prev`. If the room has moved on, the server answers `409`, so one player can't overwrite the other's newer board.
- **Storage:** each room is one Cloudflare Durable Object holding a single JSON snapshot. It deletes itself 24 hours after the last write.
- **Refreshing:** you can reload the page mid-match and carry on. The host should reload the original page, because rejoining with the room code or invite link makes them player 2.

There are no accounts: anyone who has a room code can read and change that room.

---

## 5. Terrain

`generateTerrain(seed, pX, eX)` in [game.js](game.js) builds the map from a seed, so both players get the same field.

- **7 landscape types:** lone spires, deep canyons, multiple peaks, cliffs and plateaus, jagged ridges, mesas, and volcanic basins or wild hills.
- **Large height range:** the ground runs from `248` to `750`, a drop of up to about 500 px.
- **Safe starting spots:** the ground under each tank is levelled so nobody starts with their barrel against a wall.

---

## 6. Project files

| File | Purpose |
|---|---|
| `index.html` | Page structure, HUD, menus and room dialog |
| `style.css` | Styling, with landscape and portrait layouts |
| `game.js` | Game engine, physics, terrain, CPU player and live-match sync |
| `worker.js` | Cloudflare Worker and the `Room` Durable Object |
| `wrangler.toml` | Cloudflare deployment settings |
| `.assetsignore` | Files left out of the public deployment |
