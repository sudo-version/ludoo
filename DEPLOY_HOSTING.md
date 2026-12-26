# Deploying Ludoo anywhere (no Google Cloud dependency)

Ludoo is a standard **Node.js 22 + Socket.IO** app that also serves the built web client (`dist/`).
It no longer depends on Firebase, gcloud, or the old managed Cloud Run project — you can run the
same `server.js` + `dist/` on any host with HTTPS and WebSocket support.

> **What's fully offline on the phone:** vs AI, Pass & Play and Quantum offline modes work with no
> server at all. Only **Play Online / Friends rooms** and the web version need the server below.

---

## 1. Pick a host

Any of these works without code changes:

| Host | Type | Notes |
| :--- | :--- | :--- |
| **Render** | Web Service → Docker | Free/cheap instance, WebSockets supported. Set **Instances = 1** (Socket.IO rooms live in memory). |
| **Railway** | Deploy from repo / Dockerfile | Simple env-var UI; keep replicas = 1. |
| **Fly.io** | `fly launch` (detects Dockerfile) | Set `min_machines_running = 1`, `auto_stop_machines = false` so live rooms aren't killed. |
| **Koyeb / Hetzner / DigitalOcean / any VPS** | Docker or Node 22 | Put Caddy/nginx in front for HTTPS + WebSocket. |
| **Your own domain on any of the above** | Custom domain | Recommended for the Play Store privacy-policy URL. |

**Single instance is required** while rooms/matchmaking are stored in memory (same reason the old
Cloud Run setup used `--max=1`). If you later need horizontal scaling, move rooms to Redis.

---

## Render free tier (step-by-step)

> **Current deployment:** **https://ludoo-9mss.onrender.com** — service `ludoo`, Docker runtime,
> Free plan, Singapore, built from https://github.com/sudo-version/ludoo (auto-deploys on push to `main`).

This repo ships a ready `render.yaml` Blueprint (Docker runtime, Free plan, Singapore region,
health check `/api/health`, `NODE_ENV=production`).

1. **Put the code in a Git repo** (GitHub/GitLab). Private or public both work when connected to Render.
2. **Render Dashboard → New + → Blueprint** → pick the repo → **Apply**.
   - Or **New + → Web Service → Public Git repository** → paste the repo URL → Runtime **Docker**,
     Region **Singapore**, Instance Type **Free**, Health Check Path `/api/health`,
     environment variable `NODE_ENV=production`.
3. Wait for the first build (≈2–3 min). Your site is live at `https://<service-name>.onrender.com`
   (e.g. `https://ludoo.onrender.com`).
   - No URL configuration needed: Render injects `RENDER_EXTERNAL_URL`, and `server.js`
     automatically adds that exact origin to CORS, Socket.IO and CSP. Wrong/rogue subdomains stay blocked.
4. Verify:
   ```bash
   curl -s https://<service-name>.onrender.com/api/health     # {"ok":true}
   TEST_URL=https://<service-name>.onrender.com node tests/socket.test.js
   ```
5. Build the Android app against the Render URL and upload the new `.aab`:
   ```bash
   VITE_SERVER_URL=https://<service-name>.onrender.com npm run build
   npx cap sync android
   cd android && ./gradlew bundleRelease assembleRelease --no-daemon
   ```
6. **Free tier behaviour to know:**
   - The service sleeps after ~15 minutes without traffic; the first request then takes ~30–60 s to
     wake it. The web app shows the normal connecting state and Socket.IO reconnects automatically.
   - No persistent disk on Free: `.data/identities.json` resets when the instance restarts. Players
     keep their locked username because the app keeps its `authSecret` on-device and transparently
     re-registers on reconnect.
   - Keep it at **1 instance** (in-memory rooms/matchmaking).
   - **Custom domain:** Render → your service → Settings → Custom Domains, then add
     `PUBLIC_ORIGINS=https://your-domain.com` (comma-separate multiple domains) in Environment.

---

## 2. Build the client for your new URL

The web client uses the same origin automatically. The **Android app needs the absolute server URL
at build time**:

```bash
# .env (copy from .env.example) or inline:
VITE_SERVER_URL=https://your-ludoo-host.example.com npm run build
npx cap sync android
```

For the web-only build on the same host, `VITE_SERVER_URL` can be anything (same-origin is used).

---

## 3. Run it

### Option A — Docker (any host)

```bash
docker build -t ludoo .
docker run -d --name ludoo -p 8080:8080 \
  -e PUBLIC_URL=https://your-ludoo-host.example.com \
  -v ludoo-data:/app/.data \
  ludoo
```

- `Dockerfile` uses `node:22-alpine`, installs production dependencies only, runs as the non-root
  `node` user and starts `node server.js`.
- `/app/.data` is where `identities.json` (permanent username registry) is written. Mount a volume
  or persistent disk there if you can. If the host has an ephemeral filesystem, identities still
  re-register transparently from each device's locally stored `authSecret` (same behaviour as the
  previous Cloud Run setup).

### Option B — Node directly (VPS / PM2 / systemd)

```bash
npm ci --omit=dev          # production dependencies
VITE_SERVER_URL=https://your-ludoo-host.example.com npm run build   # build dist once
PUBLIC_URL=https://your-ludoo-host.example.com NODE_ENV=production PORT=8080 node server.js
```

Put **Caddy** (auto HTTPS + WebSocket) in front, e.g. `/etc/caddy/Caddyfile`:

```caddyfile
your-ludoo-host.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

nginx works too — remember `proxy_http_version 1.1`, `Upgrade`/`Connection` headers for `/socket.io/`.

### Render / Railway quick setup

1. Push/paste this project to a Git repo or upload it.
2. Render: **New → Web Service → Runtime: Docker** (uses the included `Dockerfile`).
   Railway: **New Project → Deploy from repo** (Dockerfile auto-detected).
3. Environment variables:
   - `PUBLIC_URL=https://<your service URL or custom domain>`
   - (optional) `PUBLIC_ORIGINS=https://www.<your domain>` for extra allowed origins
4. Health check path: `/api/health`
5. Instances / replicas: **1**
6. Open `https://<your-url>/api/health` → `{"ok":true}` and `https://<your-url>/` → Ludoo home screen.

---

## 4. Environment variables

| Variable | Where | Purpose |
| :--- | :--- | :--- |
| `VITE_SERVER_URL` | Build-time (`.env` / shell) | Backend URL baked into the Android app (and web if cross-origin). |
| `PUBLIC_URL` | Runtime (`server.js`) | Your public origin — added to exact CORS/Socket.IO allowlist and CSP `connect-src`. |
| `PUBLIC_ORIGINS` | Runtime | Extra comma-separated origins (e.g. `https://www.example.com`). |
| `PORT` | Runtime | Listen port (hosts usually set it; default `8080`). |
| `HOST` | Runtime | Bind address (defaults to `0.0.0.0` in production / `127.0.0.1` in local dev). |
| `TRUST_PROXY=1` | Runtime | Use the last `X-Forwarded-For` hop for rate limiting (automatic when `NODE_ENV=production`). |

The old `https://ludooo.cloud.run` and `*.run.app` origins remain as built-in defaults so existing
installs keep working; they are not required. Security stays strict: exact origins only, no wildcards.

---

## 5. Verify the deployment

```bash
curl -s https://your-ludoo-host.example.com/api/health
TEST_URL=https://your-ludoo-host.example.com node tests/socket.test.js
```

Then rebuild the Android bundle (it reads `VITE_SERVER_URL` from `.env`):

```bash
VITE_SERVER_URL=https://your-ludoo-host.example.com npm run build
npx cap sync android
```

See [`PLAY_STORE_UPDATE.md`](./PLAY_STORE_UPDATE.md) for signing and uploading the `.aab`.
