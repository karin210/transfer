<script setup lang="ts">
/** Live view of one trip: a status bar over the vehicle map. */
const props = defineProps<{ tripId: string }>();

const { isConnected, vehicleLocation } = useTripLocation(props.tripId);

const statusMessage = computed(() => {
  if (!isConnected.value) {
    return 'Connecting to live tracking…';
  }
  if (!vehicleLocation.value) {
    return 'Waiting for the driver to share their location…';
  }
  return 'Live: the vehicle position updates as it moves.';
});

const lastUpdateTime = computed(() =>
  vehicleLocation.value ? new Date(vehicleLocation.value.recordedAt) : null,
);
</script>

<template>
  <section class="live-trip" aria-labelledby="live-trip-heading">
    <header class="live-trip__status">
      <h1 id="live-trip-heading">Your delivery</h1>
      <p role="status" :data-live="isConnected && vehicleLocation !== null">{{ statusMessage }}</p>
      <p v-if="lastUpdateTime" class="live-trip__updated">
        Last update
        <time :datetime="lastUpdateTime.toISOString()">{{ lastUpdateTime.toLocaleTimeString() }}</time>
      </p>
    </header>
    <TrackingVehicleMap class="live-trip__map" :vehicle-location="vehicleLocation" />
  </section>
</template>

<style scoped>
.live-trip {
  display: grid;
  grid-template-rows: auto 1fr;
  block-size: 100%;
}

.live-trip__status {
  display: grid;
  gap: var(--space-xs);
  padding: var(--space-m) var(--space-l);
  background: var(--color-surface);
  border-block-end: 1px solid var(--color-secondary);
}

.live-trip__status h1 {
  margin: 0;
  font-size: clamp(1.25rem, 1.1rem + 0.6vw, 1.6rem);
}

.live-trip__status p {
  margin: 0;
}

[data-live='true'] {
  color: var(--color-status-ok);
}

.live-trip__updated {
  color: var(--color-text-muted);
}

.live-trip__map {
  min-block-size: 0;
}
</style>
