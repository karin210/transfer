# Real-time protocol

**Status:** implemented in `tracking-server/src/server.ts` and `tracking-server/src/tripLocation.ts` (server), and in `app/composables/useDriverGeolocation.ts` and `app/composables/useTripLocation.ts` (browser). Socket.io 4.8 on both sides.

This doc covers the Socket.io events, the location payload, the rules the server applies to them, and the state the server keeps. If this doc and the code disagree, the server code wins.

## Connection

- **URL:** the tracking server root. The browser reads it from `runtimeConfig.public.trackingServerUrl`.
- **Transport:** WebSocket only (`transports: ['websocket']` in `app/utils/createTrackingSocket.ts`).
- **CORS:** the server only accepts origins listed in `ALLOWED_ORIGINS` (see [deployment.md](deployment.md#environment-variables)).
- **Message size limit:** `maxHttpBufferSize` is 10 000 bytes. One location is about 200 bytes.

## Rooms

There is one room per trip, named `trip:<tripId>` (function `getTripRoom`). Only customers join rooms. The driver never joins one; it only publishes to it.

## Events sent by the browser

### Event `trip:watch` (customer → server)

- **Payload:** the trip id (a string).
- **Effect:** the socket joins the room `trip:<tripId>`. If the server has a last location for that trip, it sends that location right away with `driver:location` to this socket only.
- **Invalid id:** ignored silently.
- **When sent:** by `useTripLocation` on every `connect`, because a reconnect starts a new connection with no rooms.

### Event `driver:location` (driver → server)

- **Payload:** a [`DriverLocation`](#payload-driverlocation).
- **Effect:** the server validates it and stores it as the trip's last location. Then it relays it to the room `trip:<tripId>`. The sending socket does not get it back.
- **Invalid payload:** ignored silently. See [Validation rules](#validation-rules).
- **Older than the stored location** (`recordedAt` is earlier): ignored, so the vehicle never moves backwards in time.
- **When sent:** by `useDriverGeolocation` for each accepted GPS reading while connected, and again with the last reading on every `connect`.

## Events sent by the server

### Event `driver:location` (server → customer)

- **Payload:** the validated `DriverLocation`. It contains only the known fields: any extra properties the driver sent are dropped.
- **When sent:** to the trip's room for every accepted update, and to a single socket when it joins with `trip:watch`.
- **Browser handling:** `useTripLocation` also ignores locations for another trip and locations older than the one it has.

## Payload `DriverLocation`

Defined twice: `shared/types/tracking.ts` (browser) and `tracking-server/src/tripLocation.ts` (server). Keep the two in sync.

| Field | Type | Meaning |
| --- | --- | --- |
| `tripId` | `string` | The trip this reading belongs to |
| `latitude` | `number` | Degrees |
| `longitude` | `number` | Degrees |
| `accuracy` | `number` | Radius of uncertainty, in metres |
| `heading` | `number \| null` | Degrees clockwise from true north, `null` when standing still or unknown (the browser turns `NaN` into `null`) |
| `speed` | `number \| null` | Metres per second, `null` when unknown |
| `recordedAt` | `number` | When the device took the reading, in ms since the Unix epoch (`GeolocationPosition.timestamp`) |

`heading` and `speed` are sent but not used by the map yet.

## Validation rules

Applied by `parseDriverLocation` and `isValidTripId` in `tracking-server/src/tripLocation.ts`. A payload that breaks any rule is dropped as a whole.

| Field | Rule |
| --- | --- |
| `tripId` | matches `/^[A-Za-z0-9_-]{8,64}$/` (UUIDs fit) |
| `latitude` | finite number, -90 to 90 |
| `longitude` | finite number, -180 to 180 |
| `accuracy` | finite number, 0 to 100 000 |
| `heading` | `null`/missing, or a finite number from 0 to 360 |
| `speed` | `null`/missing, or a finite number from 0 to 150 (540 km/h) |
| `recordedAt` | finite number, from 0 up to the server's time plus 60 s (allows for device clocks running slightly ahead) |

The trip id rule also lives in `shared/utils/tripId.ts`, where the pages use it. Both copies must change together.

## Server state

### Map `lastLocationByTrip`

In `tracking-server/src/server.ts`. For each trip id, it stores the last accepted `DriverLocation` and the server time it arrived (`receivedAt`).

- It lets a customer who opens the page late see the vehicle at once.
- A sweep every 10 minutes (`STALE_TRIP_SWEEP_EVERY_MS`) deletes trips with no update for 1 hour (`STALE_TRIP_AFTER_MS`). The sweep uses the server's arrival time, not the device's `recordedAt`.
- It is lost when the process restarts or the Fly machine stops. The driver's next reading, or its re-send on reconnect, fills it again.

## HTTP routes

### Route `GET /health`

Returns `200 ok`. Fly.io's health check calls it. Every other non-Socket.io path returns `404`.

## Authorization

There is none yet: the trip id works as a bearer secret. It is a random UUID, so it can't be guessed, but every customer who has the link knows it. That means:

- anyone with the id can watch the trip (intended: it's the share link);
- anyone with the id can also publish `driver:location` for it (not intended).

The planned fix: give the driver a separate secret (or a verified login token) when the trip is created. The `driver:location` handler should then check it before storing or relaying anything. Until that is done, do not rely on the location being genuine.
