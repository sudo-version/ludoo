# Ludoo

Full-stack Ludo game (Web + Android via Capacitor 7) with Classic, Quick, and futuristic **Quantum** modes, no-login permanent locked usernames, intelligent AI, private friend rooms, matchmaking, and Pass & Play.

Current release: **v1.0.18** (`versionCode 20`).

- **Live web + multiplayer backend:** https://ludoo-9mss.onrender.com (Render free tier, Singapore)
- **Source repo:** https://github.com/sudo-version/ludoo

Docs: [`DEPLOY_HOSTING.md`](./DEPLOY_HOSTING.md) — run the server + web app on **any** host (Render free tier via the included `render.yaml`, Docker, Railway, Fly.io, VPS…), no Google Cloud required · [`PLAY_STORE_UPDATE.md`](./PLAY_STORE_UPDATE.md) — sign the `.aab` and publish to Google Play Console · [`handoff.md`](./handoff.md) — architecture & historical handoff notes.

The project does not depend on Firebase or gcloud. Runtime configuration is done with environment variables (see [`.env.example`](./.env.example)): the server works on any HTTPS host with WebSockets, and the Android app connects to whatever `VITE_SERVER_URL` you build it with (offline modes work with no server at all).

## What's new in v1.0.18

- **High-end Ludo King-style board** — glossy gradient yards, raised white yard cards with soft shadows and embossed stars, beveled track tiles, metallic sockets, faceted centre triangles with a gold star medallion (and animated Quantum core), crisp double rim, plus ambient table spotlight/vignette behind the board.
- **Premium dice skins** — Classic Ivory, Royal Ruby, Obsidian Gold and Quantum Neon; buy with coins in Profile → Dice Skins and equip instantly across the game.
- **Coins currency + Daily Bonus** — every match earns coins (more for wins, captures and online/Quantum play), plus a daily login bonus that grows with a 7-day streak (60 → 180 coins).
- **Ludo King-style 3-player online matchmaking** — Play Online now supports 2, 3 or 4 players (server queue + bots + colours updated).
- **Extra game feel** — token landing pop, capture shockwave ring, victory screen shows coins earned alongside XP.
- **More security hardening** — extra isolation headers (`Cross-Origin-Resource-Policy`, `X-Permitted-Cross-Domain-Policies`, `Origin-Agent-Cluster`), tighter CSP (`frame-src/child-src 'none'`, `manifest-src`), per-IP join brute-force limiter, strict client-side quick-chat allowlist validation.

## What's new in v1.0.17

- **Auto-save & resume for offline matches** — every roll and move is checkpointed, so closing the app, switching apps, or refreshing the page never loses an unfinished vs AI / Pass & Play game.
- **Smart Move Hints (offline coach)** — sparkles the strongest legal move when several distinct options exist (toggle in Profile). Never shown in online matches.
- **Player progression** — XP after every match, levels, seven rank tiers (Rookie → Legend) and 14 unlockable achievements shown in the Profile modal; the Victory screen shows XP gained, placement, progress and level-ups.
- **Smoother board animation** — tokens move with GPU-composited transforms instead of layout-triggering `left/top`; the board artwork and pins are memoized so per-hop updates stay tiny.
- **Native Android polish** — real device haptics and screen-awake during live matches via a capability-limited `LudooNative` bridge (with Web Wake Lock + `navigator.vibrate` fallbacks on the web).
- **Faster match endings** — the game now ends the instant a player brings their required tokens home, ranking the rest by progress instead of making everyone wait.
- **Reconnect hardening** — reattaching to an online match invalidates stale in-flight animations and re-drains queued room events, eliminating a rare stale-state race.
- **More quick reactions** — 15 emojis and 12 phrases for online and offline play.

## Quick Start

```bash
npm install          # or: bun install
npm run test         # engine + progression + persistence tests
npm run build        # build production web assets to dist/
npm start            # start server on http://127.0.0.1:8080
```

## Socket.IO & Security Tests

```bash
# Against a local server running on port 8080:
TEST_URL=http://127.0.0.1:8080 node tests/socket.test.js

# Against any deployed server:
TEST_URL=https://your-ludoo-host.example.com node tests/socket.test.js
```

## Run with Docker (any host)

```bash
docker build -t ludoo .
docker run -d -p 8080:8080 -e PUBLIC_URL=https://your-ludoo-host.example.com -v ludoo-data:/app/.data ludoo
```

Full hosting instructions (Render / Railway / Fly.io / VPS, env vars, custom domain) are in [`DEPLOY_HOSTING.md`](./DEPLOY_HOSTING.md).

## Android Release Build (`com.ludoo.game`, `minSdk 24`, `targetSdk 36`)

1. Configure your upload key in `android/keystore.properties` (template: `android/keystore.properties.example`; never commit the real file). The release bundle is signed with the original devbox upload key (SHA-256 `44ae66d5…ed0590c`) — no Play upload-key reset needed; see [`PLAY_STORE_UPDATE.md`](./PLAY_STORE_UPDATE.md).
2. Build and sync with your backend URL (use your own domain once deployed; Capacitor 7.6 requires JDK 21):
   ```bash
   VITE_SERVER_URL=https://your-ludoo-host.example.com npm run build
   npx cap sync android
   cd android && ./gradlew bundleRelease assembleRelease --no-daemon --init-script mirror.init.gradle
   ```
3. Upload `ludoo-release.aab` to Google Play Console — see [`PLAY_STORE_UPDATE.md`](./PLAY_STORE_UPDATE.md) (includes the one-time Play App Signing upload-key reset if you don't have the original key).

## Tests & Modules

- `tests/engine.test.js` — board geometry, rules, AI, Quantum mode, immediate match end on first finisher.
- `tests/progress.test.js` — XP formula, level thresholds, tier mapping, achievements.
- `tests/persist.test.js` — checkpoint validation/rejection, prefs, stats & legacy migration.
- `tests/socket.test.js` — security headers, identity, rooms, matchmaking, reconnect (run against a live server).
- `shared/progress.js` — pure progression helpers used by the client and tests.
- `src/utils/native.js` — native bridge wrapper for haptics and keep-awake.
