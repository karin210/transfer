import type { DriverLocation } from '#shared/types/tracking';
import type { TrackingSocket } from '~/utils/createTrackingSocket';

export interface TripLocation {
  isConnected: Readonly<Ref<boolean>>;
  /** The newest known vehicle position, or null until the driver sends one. */
  vehicleLocation: Readonly<Ref<DriverLocation | null>>;
}

/**
 * Customer side of the live tracking: joins the room of `tripId` on the
 * tracking server and keeps `vehicleLocation` up to date while mounted.
 */
export function useTripLocation(tripId: string): TripLocation {
  const { trackingServerUrl } = useRuntimeConfig().public;

  const isConnected = ref(false);
  const vehicleLocation = shallowRef<DriverLocation | null>(null);

  let socket: TrackingSocket | null = null;

  onMounted(() => {
    socket = createTrackingSocket(trackingServerUrl);

    // Rooms belong to a connection, so join again after every reconnect.
    // The server answers with the last known location straight away.
    socket.on('connect', () => {
      isConnected.value = true;
      socket?.emit('trip:watch', tripId);
    });
    socket.on('disconnect', () => {
      isConnected.value = false;
    });

    socket.on('driver:location', (location) => {
      const isNewer = !vehicleLocation.value || location.recordedAt > vehicleLocation.value.recordedAt;
      if (location.tripId === tripId && isNewer) {
        vehicleLocation.value = location;
      }
    });
  });

  onBeforeUnmount(() => {
    socket?.disconnect();
  });

  return { isConnected, vehicleLocation };
}
