/**
 * Same rule the tracking server enforces: URL-safe ids such as UUIDs.
 * Checking it in the browser only gives a clearer message early; the server
 * validates every id it receives on its own.
 */
const TRIP_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidTripId(value: unknown): value is string {
  return typeof value === 'string' && TRIP_ID_PATTERN.test(value);
}
