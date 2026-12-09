import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    svelte(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["fonts/*.woff2", "icons/icon.svg"],
      manifest: {
        name: "Shotgun",
        short_name: "Shotgun",
        description: "Share the car: calendar, parking spot and costs.",
        display: "standalone",
        start_url: "/",
        scope: "/",
        background_color: "#f5f2ea",
        theme_color: "#f5f2ea",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        // "Where is the car" must never be stale: API is network-only.
        runtimeCaching: [
          { urlPattern: /^\/api\//, handler: "NetworkOnly" },
          {
            urlPattern: /^https:\/\/[abc]\.tile\.openstreetmap\.org\//,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "osm-tiles", expiration: { maxEntries: 300 } },
          },
        ],
      },
    }),
  ],
  server: { proxy: { "/api": "http://localhost:3000" } },
});
