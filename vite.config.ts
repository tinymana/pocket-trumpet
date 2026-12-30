import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** `PREVIEW=1 npx vite build --outDir dist-preview` makes a copy without the service worker, for hosts that forbid one. */
const preview = !!process.env.PREVIEW;

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', assetsInlineLimit: 0 },
  plugins: [
    react(),
    !preview && VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Pocket Trumpet', short_name: 'Pocket Trumpet', description: 'A playable trumpet with lessons, a backing band and a recording studio.',
        theme_color: '#000000', background_color: '#000000', display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'any', start_url: './', scope: './', categories: ['music', 'education'],
        icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
      },
      // Everything, sounds included, is stored at install, so the horn and the band work with no signal.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,ptbank,ptpack}'], maximumFileSizeToCacheInBytes: 4_000_000 },
    }),
  ],
});
