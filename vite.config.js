import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { resolve } from 'path'
import { commitSha } from './brand-kit/scripts/commit-sha.mjs'

export default defineConfig({
  define: {
    __COMMIT_SHA__: JSON.stringify(commitSha()),
  },
  // Emit JSON imports as JSON.parse('…') rather than an object literal with a
  // named export per key — far smaller/faster for the large airports.json.
  json: { namedExports: false, stringify: true },
  resolve: {
    alias: {
      '@brand/BrandBanner': resolve(import.meta.dirname, 'brand-kit/component/BrandBanner.jsx'),
      '@brand/SplashScreen': resolve(import.meta.dirname, 'brand-kit/component/SplashScreen.jsx'),
      '@brand/ChamferFrame': resolve(import.meta.dirname, 'brand-kit/component/ChamferFrame.jsx'),
      '@brand/UpdatePrompt': resolve(import.meta.dirname, 'brand-kit/component/UpdatePrompt.jsx'),
      '@brand/useUpdate': resolve(import.meta.dirname, 'brand-kit/component/useUpdate.js'),
      '@brand/TitleBarPill': resolve(import.meta.dirname, 'brand-kit/component/TitleBarPill.jsx'),
      '@brand/useTitleBarHidden': resolve(import.meta.dirname, 'brand-kit/component/useTitleBarHidden.js'),
      '@brand/Changelog': resolve(import.meta.dirname, 'brand-kit/component/Changelog.jsx'),
      '@brand/SettingsIcon': resolve(import.meta.dirname, 'brand-kit/component/SettingsIcon.jsx'),
      '@brand/SettingsWindow': resolve(import.meta.dirname, 'brand-kit/component/SettingsWindow.jsx'),
      '@brand/Select': resolve(import.meta.dirname, 'brand-kit/component/Select.jsx'),
      '@brand/DatePicker': resolve(import.meta.dirname, 'brand-kit/component/DatePicker.jsx'),
      '@brand/AccentSwatches': resolve(import.meta.dirname, 'brand-kit/component/AccentSwatches.jsx'),
      '@brand/FontPicker': resolve(import.meta.dirname, 'brand-kit/component/FontPicker.jsx'),
      '@brand/SizeSlider': resolve(import.meta.dirname, 'brand-kit/component/SizeSlider.jsx'),
      '@brand/motion': resolve(import.meta.dirname, 'brand-kit/component/motion.js'),
    },
  },
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: 'brand-kit/static/css/brand.css',  dest: 'brand', rename: { stripBase: true } },
        { src: 'brand-kit/static/css/motion.css', dest: 'brand', rename: { stripBase: true } },
        { src: 'brand-kit/static/logo/logo-mark.svg',       dest: 'brand', rename: { stripBase: true } },
        { src: 'brand-kit/static/logo/logo-mark-light.svg', dest: 'brand', rename: { stripBase: true } },
        // maplibre-gl-worker.mjs has a plain `import ... from './maplibre-gl-shared.mjs'`
        // — a real relative import, not the dynamic self-URL guess this app already
        // works around elsewhere. Copying just the worker file (e.g. via a Vite `?url`
        // import) drops that sibling, so the browser 404s on it — Vercel's SPA rewrite
        // then serves index.html for the missing path, which fails as a non-JS module.
        // Copying both files, unhashed, into the same folder keeps that relative import
        // resolving exactly as it does inside the package itself.
        {
          src: 'node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs',
          dest: 'maplibre-gl',
          rename: { stripBase: true },
        },
        {
          src: 'node_modules/maplibre-gl/dist/maplibre-gl-shared.mjs',
          dest: 'maplibre-gl',
          rename: { stripBase: true },
        },
      ],
    }),
    VitePWA({
      registerType: 'prompt',
      // Brand manifest lives at /brand/manifest.webmanifest — disable plugin generation
      manifest: false,
      workbox: {
        clientsClaim: true,
        // Include brand assets in the precache
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,ttf,webmanifest,mjs}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.exchangerate-api\.com\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'exchange-rates',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 },
              networkTimeoutSeconds: 5,
            },
          },
          // METAR / TAF — Vercel serverless proxy
          {
            urlPattern:  /\/api\/weather\b/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'weather-data',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 30 },
              networkTimeoutSeconds: 8,
            },
          },
          // NOTAM — autorouter.aero proxy
          {
            urlPattern:  /\/api\/notam\b/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'notam-data',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 30 },
              networkTimeoutSeconds: 8,
            },
          },
          // Pasted route — fix positions via autorouter.aero (rarely change)
          {
            urlPattern:  /\/api\/route\b/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'route-data',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 * 7 },
              networkTimeoutSeconds: 8,
            },
          },
          // SkyLink — shared proxy (METAR/TAF/NOTAM fallback source, ADS-B,
          // aircraft lookup, schedules boards)
          {
            urlPattern:  /\/api\/skylink\b/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'skylink-data',
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 30 },
              networkTimeoutSeconds: 8,
            },
          },
          // SIGMET — aviationweather.gov international SIGMET feed
          {
            urlPattern:  /\/api\/isigmet\b/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'sigmet-data',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 30 },
              networkTimeoutSeconds: 8,
            },
          },
          // Aladhan prayer times API — network-first, 30-min TTL, 7-day cache window
          {
            urlPattern: /^https:\/\/api\.aladhan\.com\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'prayer-api-cache',
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 7 },
              networkTimeoutSeconds: 10,
            },
          },
          // Geocoding proxy (Nominatim via /api/geocode)
          {
            urlPattern: /\/api\/geocode\b/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'geocode-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 * 30 },
              networkTimeoutSeconds: 8,
            },
          },
          // CARTO basemap style/sprites/fonts/tiles — static-ish, so
          // CacheFirst lets the Route map's Dark/Vector tabs work offline
          // once a route has loaded them at least once this install.
          // The style.json itself lives at basemaps.cartocdn.com, but the
          // sprite/glyphs/actual vector tiles it references are served from
          // tiles.basemaps.cartocdn.com — a different subdomain that the
          // previous exact-host pattern missed, so only the style document
          // (not the tiles it needs to draw) was ever getting cached.
          {
            urlPattern: /^https:\/\/(?:[a-z0-9-]+\.)+cartocdn\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'carto-basemap-tiles',
              expiration: { maxEntries: 2000, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  // maplibre-gl loads its tile-parsing code as a separate worker file via
  // `new Worker(new URL(...))` — Vite's dev dep pre-bundler flattens that
  // into a broken reference (404s), so tiles never parse and the map never
  // finishes loading. Excluding it from pre-bundling makes Vite serve it
  // natively instead, where that worker reference resolves correctly.
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  server: {
    // `vercel dev` hands the dev server the port it will proxy to via PORT;
    // ignoring it leaves vercel dev waiting forever (port 3010 hangs).
    port: Number(process.env.PORT) || 3000,
    fs: { allow: ['.'] },
  },
})
