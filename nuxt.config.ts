// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css', 'leaflet/dist/leaflet.css'],
  runtimeConfig: {
    public: {
      // URL of the Socket.io tracking server (tracking-server/). Override in
      // production with the NUXT_PUBLIC_TRACKING_SERVER_URL environment variable,
      // e.g. https://transferencia-tracking.fly.dev
      trackingServerUrl: 'http://localhost:3001',
    },
  },
});
