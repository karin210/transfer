# Running and deploying

**Status:** local development and the production build were tested on Windows with Node 24.15. The Fly.io configuration (`tracking-server/fly.toml`, `tracking-server/Dockerfile`) is written but **has not been deployed yet**. Where the Nuxt app will be hosted has not been decided.

This doc covers the requirements, local development, environment variables, and deploying the tracking server to Fly.io. Commands are for PowerShell.

## Requirements

- **Node 24.15 or newer,** pinned in `mise.toml` at the repository root. Run `mise install` once. Nuxt 4.7 needs `^24.15`, and the tracking server runs `.ts` files directly with Node's type stripping (Node 24).
- **The Fly.io CLI (`fly`),** only for deploying.

## Local development

Two processes, each in its own terminal:

```powershell
# Terminal 1: tracking server on http://localhost:3001 (restarts on file changes)
cd tracking-server
npm install
npm run dev

# Terminal 2: Nuxt app on http://localhost:3000
npm install
npm run dev
```

1. Open `http://localhost:3000`. The page adds `?trip=<id>` to the URL and asks for location access.
2. Allow location access.
3. Open the customer link the page shows (`/location?trip=<id>`).

### Testing on a phone

Browsers only give location to secure origins. `http://localhost` counts as secure, but `http://192.168.x.x:3000` does not. To use a real phone:

1. Serve the app over HTTPS, with `npx nuxt dev --https --host` or an HTTPS tunnel.
2. Set `NUXT_PUBLIC_TRACKING_SERVER_URL` (in the root `.env`) to a tracking-server URL the phone can reach. A tunnel to port 3001 works.
3. Add the app's HTTPS origin to `ALLOWED_ORIGINS` in `tracking-server/.env`.

## Scripts

| Package | Script | What it does |
| --- | --- | --- |
| root | `npm run dev` | Nuxt dev server |
| root | `npm run build` | Production build into `.output/` |
| root | `npm run preview` | Serves the production build |
| root | `npm run typecheck` | `nuxt typecheck` (vue-tsc, TypeScript 6) |
| `tracking-server` | `npm run dev` | `node --watch --env-file-if-exists=.env src/server.ts` |
| `tracking-server` | `npm start` | `node src/server.ts` (the Docker image runs the same command directly) |
| `tracking-server` | `npm run typecheck` | `tsc --noEmit` (TypeScript 7) |

## Environment variables

### Nuxt app

| Variable | Default | Purpose |
| --- | --- | --- |
| `NUXT_PUBLIC_TRACKING_SERVER_URL` | `http://localhost:3001` | URL of the tracking server the browser connects to. It overrides `runtimeConfig.public.trackingServerUrl` at runtime, so you don't need to rebuild. |

Example values: `.env.example`.

### Tracking server

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | Listening port. `fly.toml` sets `8080`. |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated origins allowed to connect (Socket.io CORS). Must list every URL the Nuxt app is served from. |

Example values: `tracking-server/.env.example`. In development, `npm run dev` loads `tracking-server/.env` if it exists. On Fly.io, both are set in the `[env]` block of `fly.toml`. Neither is secret.

## Deploying the tracking server to Fly.io

Files: `tracking-server/Dockerfile` (image `node:24-slim`, `npm ci --omit=dev`, runs `node src/server.ts` as the `node` user) and `tracking-server/fly.toml`.

```powershell
cd tracking-server
fly launch --no-deploy   # creates the Fly app; keep the existing fly.toml and Dockerfile
```

Edit `fly.toml`:

- `app`: the app name Fly created.
- `primary_region`: the region closest to your drivers. It is set to `iad` only as a placeholder.
- `ALLOWED_ORIGINS`: the Nuxt app's production URL. It is a placeholder too.

Then deploy:

```powershell
fly deploy --ha=false
```

Finally, set `NUXT_PUBLIC_TRACKING_SERVER_URL=https://<app>.fly.dev` wherever the Nuxt app runs.

### Settings in `fly.toml`

- **One machine (`--ha=false`):** the server keeps rooms and last locations in memory (see [architecture.md](architecture.md#in-memory-state-on-one-machine)). On two machines, a driver and a customer could land on different ones and never see each other. If a second machine ever gets created, run `fly scale count 1`.
- **Auto stop and start** (`auto_stop_machines = 'stop'`, `min_machines_running = 0`): the machine stops when no client is connected, and starts on the next request. Open WebSockets count as connections, so it stays up during a trip. Stopping clears the in-memory last locations.
- **Health check:** `GET /health` every 30 s.
- **Concurrency:** counted in connections, soft limit 1000, hard limit 1200. These values were chosen without load testing.
- **VM:** shared CPU, 256 MB.

## Deploying the Nuxt app

Not decided yet. Any host that runs Nuxt's Node output works: `npm run build`, then `node .output/server/index.mjs` (this was tested locally). Fly.io as a second app is one option. Whatever the host, set `NUXT_PUBLIC_TRACKING_SERVER_URL`, and add the app's URL to the tracking server's `ALLOWED_ORIGINS`.
