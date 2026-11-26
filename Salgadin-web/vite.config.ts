import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    // App instalavel: manifesto, icones e service worker que guarda so os
    // arquivos do app (nunca respostas da API, que fica em outro dominio).
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Salgadin",
        short_name: "Salgadin",
        description: "Registre pequenos gastos em segundos e saiba quanto ainda dá para gastar por dia.",
        lang: "pt-BR",
        start_url: "/dashboard",
        scope: "/",
        display: "standalone",
        background_color: "#f7f6f3",
        theme_color: "#f7f6f3",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          {
            name: "Registrar gasto",
            short_name: "Registrar",
            url: "/dashboard?registrar=1",
            icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
          },
          {
            name: "Lançamentos",
            url: "/lancamentos",
            icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        globIgnores: ["og-image.*", "og-preview.html"],
        navigateFallback: "/index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) {
            return;
          }

          if (id.includes("recharts")) {
            return "recharts";
          }

          if (id.includes("framer-motion")) {
            return "framer-motion";
          }

          if (
            id.includes("react") ||
            id.includes("react-dom") ||
            id.includes("react-router-dom")
          ) {
            return "react-vendor";
          }
        },
      },
    },
  },
});
