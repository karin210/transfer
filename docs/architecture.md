# Architecture

**Status:** implemented and tested by hand (development and production builds, with a simulated driver). The tracking server has not been deployed to Fly.io yet, and nothing has been tested with a real phone's GPS yet. There are no automated tests yet (see [Pending work](#pending-work)).

This doc covers how the app is split, what each part does, where the code lives, and why it was built this way. The Socket.io events are described in [realtime-protocol.md](realtime-protocol.md). Running and deploying are described in [deployment.md](deployment.md).

## Parts of the system

| Part | Where | Runs on | Job |
| --- | --- | --- | --- |
| Nuxt app | repository root (`app/`, `shared/`) | anywhere Nuxt runs (not chosen yet) | The two pages: the driver page `/` and the customer page `/location` |
| Tracking server | `tracking-server/` (its own npm package) | Fly.io, one machine | Relays the driver's locations to the customers of the same trip |

Data flow:

```
driver page (/)                tracking server                 customer page (/location)
watchPosition ──emit──▶ driver:location ──▶ room trip:<id> ──▶ driver:location ──▶ map marker
                                      keeps the last location per trip
```

The browser connects straight to the tracking server. The Nuxt server is not involved in real-time traffic.

## Routes

The app has exactly two routes.

### Route `/`: driver page

File: `app/pages/index.vue`.

- The route middleware (inline in `definePageMeta`) makes sure the URL has a valid `?trip=<id>`. If it doesn't, the middleware redirects to `/?trip=<new UUID>`. The redirect runs on the server during SSR, so the page never renders without a trip id. Keeping the id in the URL means a reload continues the same trip.
- It calls the composable `useDriverGeolocation(tripId)`, which starts tracking on mount. The driver does not have to press a button.
- It shows the sharing status, the connection status, the last reading, and the customer link `/location?trip=<id>` with a copy button.

### Route `/location`: customer page

Files: `app/pages/location.vue` and the component `app/components/tracking/LiveTrip.vue`.

- The page reads `?trip=<id>`. If the id is missing or invalid, it shows a "No trip to track" message instead of the map.
- The component `TrackingLiveTrip` calls `useTripLocation(tripId)` and passes the vehicle location to the map. It shows the connection status and the time of the last update.

## Composables

### Composable `useDriverGeolocation`

File: `app/composables/useDriverGeolocation.ts`. Used by the driver page.

- **On mount:** opens the socket, starts `navigator.geolocation.watchPosition` with `enableHighAccuracy: true`, `maximumAge: 0`, `timeout: 20_000`, and requests a screen wake lock.
- **On each reading:** builds a `DriverLocation` and emits `driver:location` if the socket is connected.
- **Accuracy filter:** readings with `accuracy` above `MAX_USEFUL_ACCURACY_METERS` (100 m) are skipped once a reading has been sent. They come from wifi or cell-tower fixes and make the marker jump. The first reading is always sent, so the customer sees something even with a poor fix. The 100 m value was chosen without measurements.
- **Offline readings are dropped, not queued.** Only the newest position matters. On every `connect`, the composable re-sends the last reading, so the server gets a position even if the vehicle is standing still and the GPS fires no new reading.
- **Wake lock:** the composable holds a screen wake lock so the phone does not sleep and pause tracking. The browser releases the lock when the page is hidden, so the composable requests it again on `visibilitychange`. If the lock is refused (low battery mode), tracking goes on without it.
- **Status values** (`DriverGeolocationStatus`): `starting`, `tracking`, `permission-denied`, `position-unavailable`, `unsupported`. A geolocation `TIMEOUT` error does not change the status, because the watch recovers by itself.
- **On unmount:** clears the watch, releases the wake lock and disconnects the socket.

### Composable `useTripLocation`

File: `app/composables/useTripLocation.ts`. Used by `TrackingLiveTrip`.

- On every `connect` (reconnects included), it emits `trip:watch` with the trip id. Room membership belongs to a connection, so it has to be renewed after a reconnect.
- It keeps the newest location in `vehicleLocation`. It ignores locations for another trip and locations older than the current one.

## Components

### Component `TrackingVehicleMap`

File: `app/components/tracking/VehicleMap.client.vue`. Client only, because Leaflet needs `window`. Leaflet is loaded with a dynamic `import('leaflet')` in `onMounted`.

- **Map:** starts on a world view. The first location zooms to `VEHICLE_ZOOM` (17). Tiles come from `tile.openstreetmap.org`.
- **Marker glide:** on each new location, the marker moves from its current position to the new one with `requestAnimationFrame`. The glide lasts as long as the gap since the previous reading, capped at `MAX_GLIDE_MS` (1500 ms). So the marker reaches each position just as the next one arrives, and keeps moving instead of jumping once a second. With `prefers-reduced-motion`, the marker jumps instead. The duration rule was chosen without measurements. In a test with readings every second, the map moved at every 100 ms sample.
- **Follow mode:** while following, the map recentres on the marker every animation frame. Dragging the map (`dragstart`) turns following off and shows the **Follow vehicle** button (`ButtonInterface`), which turns it back on.
- **Trail:** a polyline of every received point, drawn in `--color-primary`.
- The marker is a `divIcon` with the global class `.vehicle-marker`. Its style is in an unscoped `<style>` block, because Leaflet creates the element outside the component's scope.

### Components `ButtonTertiary` and `ButtonInterface`

Files: `app/components/button/Tertiary.vue` (the "Copy link" button) and `app/components/button/Interface.vue` (the "Follow vehicle" button). They follow the project's button kinds: one component per kind.

## Shared code and duplicated rules

| What | Nuxt app | Tracking server | Must change together |
| --- | --- | --- | --- |
| The type `DriverLocation` | `shared/types/tracking.ts` | `tracking-server/src/tripLocation.ts` | yes |
| The trip id rule `isValidTripId` (`/^[A-Za-z0-9_-]{8,64}$/`) | `shared/utils/tripId.ts` | `tracking-server/src/tripLocation.ts` | yes |
| Socket event types | `shared/types/tracking.ts` (`TrackingServerToClientEvents`, `TrackingClientToServerEvents`) | not typed; the server validates `unknown` input | the event names must match |

The tracking server is the source of truth for validation. The browser check of the trip id only produces a clearer message earlier.

The rules are duplicated because the tracking server is a separate package with its own Docker image. Sharing a module would need a workspace or a build step, and that wasn't worth it for one type and one regex.

## Configuration and styling

- **Runtime config:** `runtimeConfig.public.trackingServerUrl` in `nuxt.config.ts` (default `http://localhost:3001`, overridden by `NUXT_PUBLIC_TRACKING_SERVER_URL`).
- **Socket client:** created by `createTrackingSocket` in `app/utils/createTrackingSocket.ts`, with `transports: ['websocket']`. Skipping HTTP long-polling avoids its extra connection latency, and also the sticky sessions that polling would need if the server ever ran several machines. The cost: networks that block WebSockets cannot connect.
- **Global CSS:** `app/assets/css/main.css` (colour and spacing tokens on `:root`, box-sizing reset) and `leaflet/dist/leaflet.css`, both loaded from `nuxt.config.ts`.
- **Page titles:** the format is `Page | Transferencia`, from the `titleTemplate` in `app/app.vue`. The pages set `Driver` and `Track your delivery`.

## Design decisions

### A separate Socket.io server instead of WebSockets inside Nuxt

Chosen: a plain Node server in `tracking-server/`, deployed on its own.

Rejected: attaching Socket.io to Nuxt's own server.

- In production, that needs a custom Nitro entry.
- In development, Nuxt's dev server has no supported place to attach a Socket.io server. The `listen` hook runs again on every reload, and the CLI's own `upgrade` handler sees every WebSocket.
- The Socket.io guide for Nuxt relies on Nitro's experimental WebSocket support and on private `crossws` internals.

The cost of the chosen design: two deployments, and a CORS allow-list (`ALLOWED_ORIGINS`).

### In-memory state on one machine

Trip rooms and the last location of each trip live in the server's memory (`lastLocationByTrip` in `tracking-server/src/server.ts`). This is the simplest design that works. It requires exactly one Fly machine. Scaling out needs the Socket.io Redis adapter, plus shared storage for the last locations.

### Leaflet with OpenStreetMap instead of Google Maps

Leaflet with OpenStreetMap needs no API key and no billing account. The earlier prototype in `../tracking` used Google Maps. Swapping the tile provider only means changing the URL in `VehicleMap.client.vue`.

### Node type stripping for the tracking server

The server is TypeScript run directly by Node 24, so there is no build step. Its `tsconfig.json` sets `erasableSyntaxOnly`, which limits the code to syntax Node can strip: no enums and no parameter properties. `tsc --noEmit` only type-checks. Local imports use the package `imports` alias `#src/*` with `.ts` extensions.

## Known limits

- **No background tracking.** A web page only gets positions while it is open. The wake lock keeps the screen on, but if the driver locks the phone or closes the tab, updates stop.
- **No authentication.** The trip id acts as a share link. Anyone who has it can watch the trip, and can also send `driver:location` for it. See [realtime-protocol.md](realtime-protocol.md#authorization).
- **No rate limit** on `driver:location`. A client can flood a room with valid updates.
- **Public OpenStreetMap tiles** are for light use only. Production traffic needs a tile provider.
- **Secure origin needed.** Geolocation only works on HTTPS pages and on `localhost`.

## Pending work

- Driver authorization on the tracking server: only the assigned driver may publish for a trip.
- Automated tests. The relay was tested by hand with a script: late join, out-of-order readings, invalid payloads, extra fields stripped, and room isolation. The pages were tested in the browser. None of these checks are in the repository yet.
- Choose where the Nuxt app is hosted, and set `ALLOWED_ORIGINS` on the tracking server to that URL.
- First real Fly.io deploy, and a field test with a phone in a moving vehicle.
- ESLint, with `lint` and `lint:fix` scripts.
