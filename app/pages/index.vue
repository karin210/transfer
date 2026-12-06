<script setup lang="ts">
import type { DriverGeolocationStatus } from '~/composables/useDriverGeolocation';

/**
 * Driver page. Opening it starts sharing the device location for a trip.
 * The trip id lives in the URL (`/?trip=<id>`) so a reload keeps the same
 * trip; without one, a new trip id is generated.
 */
definePageMeta({
  middleware: (to) => {
    if (!isValidTripId(to.query.trip)) {
      return navigateTo({ path: to.path, query: { trip: crypto.randomUUID() } }, { replace: true });
    }
  },
});

const route = useRoute();
// The middleware above guarantees a valid id before the page renders.
const tripId = String(route.query.trip);

useHead({ title: 'Driver' });

const { status, isConnected, lastLocation } = useDriverGeolocation(tripId);

const statusMessageByStatus: Record<DriverGeolocationStatus, string> = {
  starting: 'Waiting for your location… Allow location access if the browser asks.',
  tracking: 'Sharing your location. Keep this page open.',
  'permission-denied': 'Location access is blocked. Allow it in the browser settings and reload the page.',
  'position-unavailable': 'Your location is unavailable. Check that GPS is turned on.',
  unsupported: 'This browser cannot share its location.',
};
const statusMessage = computed(() => statusMessageByStatus[status.value]);

const trackingPath = `/location?trip=${encodeURIComponent(tripId)}`;
const trackingUrl = useRequestURL().origin + trackingPath;

const copyFeedback = ref('');
async function copyTrackingUrl(): Promise<void> {
  try {
    await navigator.clipboard.writeText(trackingUrl);
    copyFeedback.value = 'Link copied.';
  } catch {
    copyFeedback.value = 'Could not copy. Select the link and copy it by hand.';
  }
}
</script>

<template>
  <main class="driver">
    <header>
      <h1>Driver</h1>
      <p class="driver__trip">Trip <code>{{ tripId }}</code></p>
    </header>

    <section aria-labelledby="driver-status-heading" class="driver__card">
      <h2 id="driver-status-heading">Location sharing</h2>
      <p role="status" :data-status="status">{{ statusMessage }}</p>
      <p :data-connected="isConnected">
        {{ isConnected ? 'Connected to the tracking server.' : 'Connecting to the tracking server…' }}
      </p>
      <dl v-if="lastLocation" class="driver__reading">
        <dt>Last position</dt>
        <dd>{{ lastLocation.latitude.toFixed(5) }}, {{ lastLocation.longitude.toFixed(5) }}</dd>
        <dt>Accuracy</dt>
        <dd>± {{ Math.round(lastLocation.accuracy) }} m</dd>
        <dt>Taken at</dt>
        <dd>
          <time :datetime="new Date(lastLocation.recordedAt).toISOString()">
            {{ new Date(lastLocation.recordedAt).toLocaleTimeString() }}
          </time>
        </dd>
      </dl>
    </section>

    <section aria-labelledby="driver-share-heading" class="driver__card">
      <h2 id="driver-share-heading">Customer tracking link</h2>
      <p><NuxtLink :to="trackingPath" target="_blank">{{ trackingUrl }}</NuxtLink></p>
      <ButtonTertiary @click="copyTrackingUrl">Copy link</ButtonTertiary>
      <p role="status" class="driver__feedback">{{ copyFeedback }}</p>
    </section>
  </main>
</template>

<style scoped>
.driver {
  display: grid;
  gap: var(--space-l);
  max-inline-size: 40rem;
  margin-inline: auto;
  padding: var(--space-l);
}

.driver h1,
.driver h2,
.driver p {
  margin: 0;
}

.driver header {
  display: grid;
  gap: var(--space-xs);
}

.driver__trip {
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.driver__card {
  display: grid;
  gap: var(--space-s);
  justify-items: start;
  padding: var(--space-l);
  border-radius: var(--radius);
  background: var(--color-surface);
}

.driver__card a {
  color: var(--color-tertiary);
  overflow-wrap: anywhere;
}

[data-status='tracking'],
[data-connected='true'] {
  color: var(--color-status-ok);
}

[data-status='permission-denied'],
[data-status='position-unavailable'],
[data-status='unsupported'] {
  color: var(--color-status-error);
}

.driver__reading {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--space-xs) var(--space-m);
  margin: 0;
}

.driver__reading dt {
  color: var(--color-text-muted);
}

.driver__reading dd {
  margin: 0;
}

.driver__feedback:empty {
  display: none;
}
</style>
