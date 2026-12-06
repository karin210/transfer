<script setup lang="ts">
import type * as Leaflet from 'leaflet';
import type { DriverLocation } from '#shared/types/tracking';

/**
 * Map that follows one vehicle. Between two GPS readings the marker glides
 * from the old position to the new one, so it moves continuously instead of
 * jumping once per second. Client only (`.client.vue`): Leaflet needs `window`.
 */
const props = defineProps<{ vehicleLocation: DriverLocation | null }>();

const VEHICLE_ZOOM = 17;
/** Longest glide; a longer gap between readings (e.g. after a reconnect) jumps faster. */
const MAX_GLIDE_MS = 1500;

const mapElement = useTemplateRef<HTMLElement>('mapElement');
const isFollowingVehicle = ref(true);

let leaflet: typeof Leaflet | null = null;
let map: Leaflet.Map | null = null;
let vehicleMarker: Leaflet.Marker | null = null;
let trail: Leaflet.Polyline | null = null;
let glideFrameId: number | null = null;
let lastReadingAt = 0;
let isUnmounted = false;

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function showVehicleAt(position: Leaflet.LatLng): void {
  vehicleMarker?.setLatLng(position);
  if (isFollowingVehicle.value) {
    map?.panTo(position, { animate: false });
  }
}

function glideVehicle(from: Leaflet.LatLng, to: Leaflet.LatLng, durationMs: number): void {
  const L = leaflet;
  if (!L) {
    return;
  }
  if (glideFrameId !== null) {
    cancelAnimationFrame(glideFrameId);
  }
  const startedAt = performance.now();

  const step = (now: number): void => {
    const progress = durationMs > 0 ? Math.min((now - startedAt) / durationMs, 1) : 1;
    const latitude = from.lat + (to.lat - from.lat) * progress;
    const longitude = from.lng + (to.lng - from.lng) * progress;
    showVehicleAt(L.latLng(latitude, longitude));
    glideFrameId = progress < 1 ? requestAnimationFrame(step) : null;
  };
  glideFrameId = requestAnimationFrame(step);
}

function moveVehicle(location: DriverLocation): void {
  if (!leaflet || !map || !vehicleMarker || !trail) {
    return;
  }
  const target = leaflet.latLng(location.latitude, location.longitude);
  trail.addLatLng(target);

  const now = performance.now();
  const msSinceLastReading = now - lastReadingAt;
  lastReadingAt = now;

  // First reading: place the marker and zoom in on it.
  if (!map.hasLayer(vehicleMarker)) {
    vehicleMarker.setLatLng(target).addTo(map);
    map.setView(target, VEHICLE_ZOOM);
    return;
  }

  // Glide for about as long as the last gap between readings, so the marker
  // reaches each position just as the next one arrives.
  const glideMs = prefersReducedMotion() ? 0 : Math.min(msSinceLastReading, MAX_GLIDE_MS);
  glideVehicle(vehicleMarker.getLatLng(), target, glideMs);
}

function followVehicle(): void {
  isFollowingVehicle.value = true;
  if (vehicleMarker && map?.hasLayer(vehicleMarker)) {
    map.panTo(vehicleMarker.getLatLng());
  }
}

onMounted(async () => {
  const leafletModule = await import('leaflet');
  if (isUnmounted || !mapElement.value) {
    return;
  }
  leaflet = leafletModule;

  // Start on a world view; the first reading zooms in on the vehicle.
  map = leaflet.map(mapElement.value).setView([0, 0], 2);
  leaflet
    .tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    })
    .addTo(map);

  const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim();
  trail = leaflet.polyline([], { color: primaryColor, weight: 5, opacity: 0.6 }).addTo(map);
  vehicleMarker = leaflet.marker([0, 0], {
    icon: leaflet.divIcon({ className: 'vehicle-marker', iconSize: [22, 22] }),
    keyboard: false,
    title: 'Vehicle',
  });

  // Dragging the map means the customer wants to look around: stop recentring.
  map.on('dragstart', () => {
    isFollowingVehicle.value = false;
  });

  if (props.vehicleLocation) {
    moveVehicle(props.vehicleLocation);
  }
});

watch(
  () => props.vehicleLocation,
  (location) => {
    if (location) {
      moveVehicle(location);
    }
  },
);

onBeforeUnmount(() => {
  isUnmounted = true;
  if (glideFrameId !== null) {
    cancelAnimationFrame(glideFrameId);
  }
  map?.remove();
});
</script>

<template>
  <div class="vehicle-map">
    <div ref="mapElement" class="vehicle-map__canvas" role="region" aria-label="Map with the vehicle's live position" />
    <ButtonInterface v-if="!isFollowingVehicle" class="vehicle-map__follow" @click="followVehicle">
      Follow vehicle
    </ButtonInterface>
  </div>
</template>

<style scoped>
.vehicle-map {
  position: relative;
  block-size: 100%;
}

.vehicle-map__canvas {
  block-size: 100%;
}

.vehicle-map__follow {
  position: absolute;
  inset-block-end: var(--space-l);
  inset-inline-start: 50%;
  translate: -50% 0;
  /* Above Leaflet's panes and controls (z-index up to 1000). */
  z-index: 1000;
}
</style>

<style>
/* Leaflet creates the marker element itself, outside this component's scope. */
.vehicle-marker {
  border: 3px solid var(--color-surface);
  border-radius: 50%;
  background: var(--color-primary);
  box-shadow: 0 0 0 2px var(--color-primary), 0 2px 8px rgb(15 23 42 / 0.4);
}
</style>
