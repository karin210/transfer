<script setup lang="ts">
/** Interface button: UI controls that improve the experience rather than complete a task. */
</script>

<template>
  <button type="button" class="button-interface">
    <slot />
  </button>
</template>

<style scoped>
.button-interface {
  padding: var(--space-s) var(--space-m);
  border: 1px solid var(--color-secondary);
  border-radius: var(--radius);
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 2px 6px rgb(15 23 42 / 0.2);
}

.button-interface:hover {
  background: var(--color-secondary);
}
</style>
