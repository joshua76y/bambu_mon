import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'Bambu Monitor',
        short_name: 'BambuMon',
        description: '拓竹3D打印机监控面板 - 支持触屏Kiosk模式',
        theme_color: '#121212',
        bg_color: '#121212',
        display: 'standalone',
        display_override: ['fullscreen', 'minimal-ui'],
        orientation: 'landscape',
        scope: '/',
        start_url: '/?kiosk=1',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  build: {
    outDir: 'dist',
  },
});
