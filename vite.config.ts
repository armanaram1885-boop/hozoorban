import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// In dev (where HMR is disabled), serve valid JS for stale /registerSW.js and
// /dev-sw.js requests so browsers never hit the HTML SPA fallback SyntaxError
// and any previously installed dev service worker cleans itself up.
function devSwCleanupPlugin(): Plugin {
  return {
    name: 'dev-sw-cleanup',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0];
        if (pathname === '/registerSW.js') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            "if ('serviceWorker' in navigator) { navigator.serviceWorker.getRegistrations().then(function (regs) { regs.forEach(function (r) { r.unregister(); }); }).catch(function () {}); }\n",
          );
          return;
        }
        if (pathname === '/dev-sw.js' || pathname === '/sw.js') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            "self.addEventListener('install', function () { self.skipWaiting(); });\nself.addEventListener('activate', function (e) { e.waitUntil((async function () { var keys = await caches.keys(); await Promise.all(keys.map(function (k) { return caches.delete(k); })); await self.registration.unregister(); })()); });\n",
          );
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    devSwCleanupPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'inline',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg', 'hozorban-logo.png'],
      manifest: {
        id: '/',
        name: 'استادیار',
        short_name: 'استادیار',
        description: 'کلان‌برنامه استادیار — حضوربان، درس‌بان و رتبه‌بان',
        theme_color: '#0e284d',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        navigateFallbackDenylist: [/\.xlsx$/i, /\.pdf$/i, /\.json$/i],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
});
