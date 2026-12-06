<script setup lang="ts">
const APP_NAME = 'Transferencia';

// Pages set only their own part; this keeps every title as "Page | Transferencia".
useHead({
  titleTemplate: (pageTitle) => (pageTitle ? `${pageTitle} | ${APP_NAME}` : APP_NAME),
  htmlAttrs: { lang: 'en' },
});
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtPage />
</template>
