# Transferencia: live delivery tracking

A Nuxt 4 app with two routes and a small Socket.io server:

- **`/`, the driver page.** Opening it starts watching the device's GPS and sends every reading to the tracking server. The trip id is in the URL (`/?trip=<id>`). If the URL has none, the page creates one, so reloading keeps the same trip. The page shows the customer link to share.
- **`/location?trip=<id>`, the customer page.** It joins that trip's room on the tracking server and shows the vehicle on a map (Leaflet + OpenStreetMap). Between readings the marker glides smoothly instead of jumping. If the customer drags the map, it stops following the vehicle until they press **Follow vehicle**.
- **`tracking-server/`, the backend.** A plain Node + Socket.io server deployed on Fly.io. It is a separate package because it deploys separately from the Nuxt app.

```
driver (/)  --driver:location-->  tracking-server  --driver:location-->  customers (/location)
                                  one room per trip;
                                  keeps the last location so late joiners see the vehicle at once
```

## Documentation

- [docs/architecture.md](docs/architecture.md): the parts of the system, routes, composables, the map component, duplicated rules, design decisions, known limits and pending work
- [docs/realtime-protocol.md](docs/realtime-protocol.md): the Socket.io events, the location payload, validation rules, server state and authorization
- [docs/deployment.md](docs/deployment.md): requirements, local development, scripts, environment variables and the Fly.io deploy

## Requirements

Node 24.15+ (pinned in `mise.toml`). Run `mise install` once.

## Development

Run both processes:

```powershell
# Terminal 1: tracking server on http://localhost:3001
cd tracking-server
npm install
npm run dev

# Terminal 2: Nuxt app on http://localhost:3000
npm install
npm run dev
```

Open `http://localhost:3000` on the driver's device, allow location access, then open the customer link it shows.

Browsers only give location to secure pages. `localhost` counts as secure, but a phone opening `http://192.168.x.x:3000` does not. To test on a real phone, use an HTTPS tunnel or `npx nuxt dev --https --host`. Then set `ALLOWED_ORIGINS` in `tracking-server/.env` to that origin.

Checks: `npm run typecheck` (Nuxt app) and `npm run typecheck` inside `tracking-server/`.

## Configuration

| Where | Variable | Purpose |
| --- | --- | --- |
| Nuxt app | `NUXT_PUBLIC_TRACKING_SERVER_URL` | URL of the tracking server. Default `http://localhost:3001` |
| tracking-server | `ALLOWED_ORIGINS` | Comma-separated origins of the Nuxt app allowed to connect (CORS) |
| tracking-server | `PORT` | Listening port. Default `3001`; Fly.io uses `8080` |

See `.env.example` and `tracking-server/.env.example`.

## Deploying the tracking server to Fly.io

```powershell
cd tracking-server
fly launch --no-deploy     # creates the app; keep the existing fly.toml and Dockerfile
# Edit fly.toml: app name, primary_region, and ALLOWED_ORIGINS = your Nuxt app's URL
fly deploy --ha=false      # one machine (see below)
```

Then set `NUXT_PUBLIC_TRACKING_SERVER_URL=https://<your-app>.fly.dev` wherever the Nuxt app runs.

**Keep it to one machine.** Trip rooms and the last known locations live in memory. If a driver and a customer landed on different machines, they would not see each other. `--ha=false` (or `fly scale count 1`) keeps a single machine. To scale out, add the Socket.io Redis adapter.

The machine stops when nobody is connected and starts again on the next connection. Open WebSockets keep it running. Last known locations are lost when it stops. The driver page sends its position again as soon as it reconnects.

## Known limits

- **Browser tracking stops when the page is closed or the phone is locked.** The driver page holds a screen wake lock so the phone doesn't sleep, but a web page cannot track in the background like a native app. The driver must keep the page open.
- **No authentication.** Anyone who has a trip id can watch that trip, and can also send locations for it. The id is a random UUID, so it works like a share link. Before real use, check on the server that only the assigned driver can publish for a trip: verify a driver token in the `driver:location` handler in `tracking-server/src/server.ts`.
- **Tiles come from the public OpenStreetMap server**, which is fine for low traffic only. For production traffic, use a tile provider (MapTiler, Stadia, etc.) by changing the URL in `app/components/tracking/VehicleMap.client.vue`.
