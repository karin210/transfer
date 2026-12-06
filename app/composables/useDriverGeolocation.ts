import type { DriverLocation } from '#shared/types/tracking';
import type { TrackingSocket } from '~/utils/createTrackingSocket';

export type DriverGeolocationStatus =
  | 'starting'
  | 'tracking'
  | 'permission-denied'
  | 'position-unavailable'
  | 'unsupported';

export interface DriverGeolocation {
  status: Readonly<Ref<DriverGeolocationStatus>>;
  isConnected: Readonly<Ref<boolean>>;
  lastLocation: Readonly<Ref<DriverLocation | null>>;
}

/**
 * Readings less precise than this (wifi or cell-tower fixes) make the marker
 * jump around, so they are only sent while no better reading exists yet.
 */
const MAX_USEFUL_ACCURACY_METERS = 100;

/**
 * Driver side of the live tracking: as soon as the component mounts, it
 * watches the device position and sends every reading to the tracking
 * server for `tripId`. Everything stops when the component unmounts.
 *
 * Browsers only report positions while the page is open, so it also holds a
 * screen wake lock to keep the phone from sleeping and pausing the tracking.
 */
export function useDriverGeolocation(tripId: string): DriverGeolocation {
  const { trackingServerUrl } = useRuntimeConfig().public;

  const status = ref<DriverGeolocationStatus>('starting');
  const isConnected = ref(false);
  const lastLocation = shallowRef<DriverLocation | null>(null);

  let socket: TrackingSocket | null = null;
  let watchId: number | null = null;
  let wakeLock: WakeLockSentinel | null = null;

  function sendLastLocation(): void {
    if (socket?.connected && lastLocation.value) {
      socket.emit('driver:location', lastLocation.value);
    }
  }

  function onPosition(position: GeolocationPosition): void {
    const { latitude, longitude, accuracy, heading, speed } = position.coords;
    status.value = 'tracking';

    if (accuracy > MAX_USEFUL_ACCURACY_METERS && lastLocation.value) {
      return;
    }

    lastLocation.value = {
      tripId,
      latitude,
      longitude,
      accuracy,
      // Some browsers report NaN instead of null while standing still.
      heading: Number.isFinite(heading) ? heading : null,
      speed: Number.isFinite(speed) ? speed : null,
      recordedAt: position.timestamp,
    };
    // Readings taken while offline are dropped instead of queued: only the
    // newest one matters, and it is re-sent on reconnect.
    sendLastLocation();
  }

  function onPositionError(error: GeolocationPositionError): void {
    if (error.code === error.PERMISSION_DENIED) {
      status.value = 'permission-denied';
    } else if (error.code === error.POSITION_UNAVAILABLE) {
      status.value = 'position-unavailable';
    }
    // TIMEOUT is transient: the watch keeps running and recovers by itself.
  }

  async function requestWakeLock(): Promise<void> {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') {
      return;
    }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      // Low battery mode or a browser policy can refuse it; tracking still works.
    }
  }

  // The browser releases the wake lock whenever the page is hidden.
  function onVisibilityChange(): void {
    if (document.visibilityState === 'visible') {
      void requestWakeLock();
    }
  }

  onMounted(() => {
    socket = createTrackingSocket(trackingServerUrl);
    socket.on('connect', () => {
      isConnected.value = true;
      sendLastLocation();
    });
    socket.on('disconnect', () => {
      isConnected.value = false;
    });

    if (!('geolocation' in navigator)) {
      status.value = 'unsupported';
      return;
    }
    watchId = navigator.geolocation.watchPosition(onPosition, onPositionError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20_000,
    });

    void requestWakeLock();
    document.addEventListener('visibilitychange', onVisibilityChange);
  });

  onBeforeUnmount(() => {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
    }
    document.removeEventListener('visibilitychange', onVisibilityChange);
    void wakeLock?.release();
    socket?.disconnect();
  });

  return { status, isConnected, lastLocation };
}
