/**
 * One GPS reading from the driver, as relayed by the tracking server.
 * The server keeps its own copy in `tracking-server/src/tripLocation.ts`
 * (it is a separate deployable package): keep the two in sync.
 */
export interface DriverLocation {
  tripId: string;
  latitude: number;
  longitude: number;
  /** Radius of uncertainty in metres, as reported by the device. */
  accuracy: number;
  /** Degrees clockwise from true north, or null when the device is not moving. */
  heading: number | null;
  /** Metres per second, or null when the device does not report it. */
  speed: number | null;
  /** When the device took the reading (ms since epoch). */
  recordedAt: number;
}

/** Events the tracking server sends to the browser. */
export interface TrackingServerToClientEvents {
  'driver:location': (location: DriverLocation) => void;
}

/** Events the browser sends to the tracking server. */
export interface TrackingClientToServerEvents {
  /** Customer: join the room of this trip to receive its locations. */
  'trip:watch': (tripId: string) => void;
  /** Driver: publish a new reading for the trip. */
  'driver:location': (location: DriverLocation) => void;
}
