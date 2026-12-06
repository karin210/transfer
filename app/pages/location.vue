<script setup lang="ts">
/**
 * Customer page: `/location?trip=<id>` shows the vehicle of that trip moving
 * live on a map.
 */
const route = useRoute();
const tripIdFromQuery = route.query.trip;
const tripId = isValidTripId(tripIdFromQuery) ? tripIdFromQuery : null;

useHead({ title: 'Track your delivery' });
</script>

<template>
  <main class="tracking">
    <TrackingLiveTrip v-if="tripId" :trip-id="tripId" />
    <section v-else class="tracking__missing" aria-labelledby="tracking-missing-heading">
      <h1 id="tracking-missing-heading">No trip to track</h1>
      <p>This link has no valid trip id. Open the tracking link the driver shared with you.</p>
    </section>
  </main>
</template>

<style scoped>
.tracking {
  block-size: 100dvh;
}

.tracking__missing {
  display: grid;
  gap: var(--space-s);
  max-inline-size: 40rem;
  margin-inline: auto;
  padding: var(--space-l);
}

.tracking__missing h1,
.tracking__missing p {
  margin: 0;
}
</style>
