import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // registered in src/lib/update.ts
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      includeAssets: ['apple-touch-icon.png', 'apple-touch-icon-167.png', 'apple-touch-icon-152.png', 'favicon.svg', 'favicon-32.png'],
      manifest: {
        name: 'iAdult',
        short_name: 'iAdult',
        display: 'standalone',
        start_url: '/',
        // Page background and dark card colour from the design tokens (src/index.css).
        background_color: '#e8e9ee',
        theme_color: '#e8e9ee',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['test/{unit,integration,component}/**/*.test.{ts,tsx}'],
    setupFiles: ['test/setup.ts'],
  },
});
