<script setup lang="ts">
/** Tertiary button: informational or contextual actions with no purchase intent. */
defineProps<{ type?: 'button' | 'submit' }>();
</script>

<template>
  <button :type="type ?? 'button'" class="button-tertiary">
    <slot />
  </button>
</template>

<style scoped>
.button-tertiary {
  padding: var(--space-s) var(--space-m);
  border: 1px solid var(--color-tertiary);
  border-radius: var(--radius);
  background: var(--color-surface);
  color: var(--color-tertiary);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.button-tertiary:hover {
  background: var(--color-secondary);
}
</style>
