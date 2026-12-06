import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { type DriverLocation, isValidTripId, parseDriverLocation } from '#src/tripLocation.ts';

/**
 * Real-time relay between a driver and the customers following their trip.
 *
 * - The driver emits `driver:location` with every GPS reading.
 * - A customer emits `trip:watch` with the trip id and from then on receives
 *   `driver:location` for that trip only (one Socket.io room per trip).
 *
 * State lives in memory, so the app must run as a single machine on Fly.io
 * (see README). Scaling out would need the Socket.io Redis adapter.
 */

const PORT = Number(process.env.PORT ?? 3001);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

/** Forget a trip once its driver has been silent this long. */
const STALE_TRIP_AFTER_MS = 60 * 60 * 1000;
const STALE_TRIP_SWEEP_EVERY_MS = 10 * 60 * 1000;

interface StoredLocation {
  location: DriverLocation;
  receivedAt: number;
}

/** The latest reading per trip, so a customer who joins late sees the vehicle at once. */
const lastLocationByTrip = new Map<string, StoredLocation>();

function getTripRoom(tripId: string): string {
  return `trip:${tripId}`;
}

const httpServer = createServer((request, response) => {
  // Fly.io health check; Socket.io handles its own /socket.io/ path before this runs.
  if (request.url === '/health') {
    response.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
    return;
  }
  response.writeHead(404).end();
});

const io = new Server(httpServer, {
  cors: { origin: ALLOWED_ORIGINS },
  // A location update is ~200 bytes; refuse anything far larger.
  maxHttpBufferSize: 10_000,
});

io.on('connection', (socket) => {
  socket.on('trip:watch', (tripIdInput: unknown) => {
    if (!isValidTripId(tripIdInput)) {
      return;
    }
    void socket.join(getTripRoom(tripIdInput));

    const lastLocation = lastLocationByTrip.get(tripIdInput);
    if (lastLocation) {
      socket.emit('driver:location', lastLocation.location);
    }
  });

  socket.on('driver:location', (locationInput: unknown) => {
    const location = parseDriverLocation(locationInput);
    if (!location) {
      return;
    }

    // Readings can arrive late after a reconnect; never move the vehicle backwards in time.
    const previous = lastLocationByTrip.get(location.tripId);
    if (previous && previous.location.recordedAt > location.recordedAt) {
      return;
    }

    lastLocationByTrip.set(location.tripId, { location, receivedAt: Date.now() });
    socket.to(getTripRoom(location.tripId)).emit('driver:location', location);
  });
});

setInterval(() => {
  const staleBefore = Date.now() - STALE_TRIP_AFTER_MS;
  for (const [tripId, stored] of lastLocationByTrip) {
    if (stored.receivedAt < staleBefore) {
      lastLocationByTrip.delete(tripId);
    }
  }
}, STALE_TRIP_SWEEP_EVERY_MS).unref();

httpServer.listen(PORT, () => {
  console.log(`Tracking server listening on port ${PORT} (origins: ${ALLOWED_ORIGINS.join(', ')})`);
});
