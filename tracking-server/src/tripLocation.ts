/**
 * The shape of one location update and the rules every update must pass
 * before the server stores or relays it. The Nuxt app keeps a copy of the
 * type in `shared/types/tracking.ts`: keep the two in sync.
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

/** UUIDs and other URL-safe ids, short enough to never bloat a room name. */
const TRIP_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidTripId(value: unknown): value is string {
  return typeof value === 'string' && TRIP_ID_PATTERN.test(value);
}

function isNumberInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function parseOptionalNumber(value: unknown, min: number, max: number): number | null | undefined {
  if (value === null || value === undefined) {
    return null;
  }
  return isNumberInRange(value, min, max) ? value : undefined;
}

/**
 * Turns an untrusted socket payload into a DriverLocation, or null if any
 * field is missing or out of range. Only the known fields are copied, so
 * extra properties a client sends are never relayed to other clients.
 */
export function parseDriverLocation(input: unknown): DriverLocation | null {
  if (typeof input !== 'object' || input === null) {
    return null;
  }
  const payload = input as Record<string, unknown>;

  const heading = parseOptionalNumber(payload.heading, 0, 360);
  const speed = parseOptionalNumber(payload.speed, 0, 150);
  const { tripId, latitude, longitude, accuracy, recordedAt } = payload;
  if (
    !isValidTripId(tripId) ||
    !isNumberInRange(latitude, -90, 90) ||
    !isNumberInRange(longitude, -180, 180) ||
    !isNumberInRange(accuracy, 0, 100_000) ||
    // A small allowance for device clocks running slightly ahead.
    !isNumberInRange(recordedAt, 0, Date.now() + 60_000) ||
    heading === undefined ||
    speed === undefined
  ) {
    return null;
  }

  return { tripId, latitude, longitude, accuracy, heading, speed, recordedAt };
}
