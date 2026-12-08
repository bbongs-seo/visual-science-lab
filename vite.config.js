import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // 상대 경로로 빌드해 GitHub Pages 하위 경로(/visual-science-lab/)나 다른 호스팅 어디서든 동작하게 한다
  base: "./",
  plugins: [
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icons/icon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "과학 놀이터",
        short_name: "과학 놀이터",
        description: "지구를 돌리고 달을 끌어 보며 배우는 초등 3D 과학 놀이터",
        lang: "ko",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "any",
        background_color: "#070b1f",
        theme_color: "#070b1f",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        clientsClaim: true,
        // 첫 설치에는 홈만 저장하고, 레슨과 사진은 실제로 열 때 저장한다.
        globPatterns: ["index.html", "assets/index-*.{js,css}"],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.href.startsWith(new URL("assets/", self.registration.scope).href)
              && /\.(?:js|css)$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "vsl-lesson-assets",
              expiration: { maxEntries: 150, purgeOnQuotaError: true },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.href.startsWith(new URL("textures/", self.registration.scope).href),
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "vsl-textures",
              expiration: { maxEntries: 12, purgeOnQuotaError: true },
            },
          },
          {
            urlPattern: ({ request }) => request.destination === "font",
            handler: "CacheFirst",
            options: { cacheName: "fonts", expiration: { maxEntries: 200 } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "node",
  },
});
