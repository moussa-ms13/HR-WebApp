import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import legacy from '@vitejs/plugin-legacy'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    legacy({
      targets: ['defaults', 'not IE 11', 'chrome >= 49', 'firefox >= 52', 'safari >= 10'],
      additionalLegacyPolyfills: ['regenerator-runtime/runtime'],
    }),
  ],
  css: {
    lightningcss: {
      targets: {
        chrome: (49 << 16),   // Chrome 49+
        firefox: (52 << 16),  // Firefox 52+
        safari: (10 << 16),   // Safari 10+
      },
    },
  },
  build: {
    cssMinify: 'lightningcss',
    modulePreload: {
      resolveDependencies(_filename, deps) {
        // Never preload heavy feature-specific chunks on initial page boot
        return deps.filter(
          (dep) =>
            !dep.includes('vendor-recharts') &&
            !dep.includes('vendor-xlsx') &&
            !dep.includes('vendor-qrcode')
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;

          const norm = id.replace(/\\/g, '/');

          // 1. Heavy spreadsheet engine (strictly isolated to Excel export views)
          if (
            /\/node_modules\/(xlsx|cfb|codepage|crc-32|adler-32|frac|ssf|wmf|word)\//.test(norm)
          ) {
            return 'vendor-xlsx';
          }

          // 2. QR engines (strictly isolated to official print views)
          if (/\/node_modules\/(qrcode\.react|react-qr-code|qr\.js)\//.test(norm)) {
            return 'vendor-qrcode';
          }

          // 3. Charting engine & its exclusive state/math sub-deps (strictly isolated to Dashboard)
          if (
            /\/node_modules\/(recharts|recharts-scale|d3-[^/]+|victory-vendor|decimal\.js-light|eventemitter3|fast-equals|internmap|delaunator|robust-predicates|@reduxjs\/toolkit|react-redux|redux|immer|reselect|es-toolkit)\//.test(
              norm
            )
          ) {
            return 'vendor-recharts';
          }

          // 4. Icon pack
          if (norm.includes('/node_modules/lucide-react/')) {
            return 'vendor-icons';
          }

          // 5. Core React runtime, routing & shared React CJS shims
          if (
            /\/node_modules\/(react|react-dom|react-router|react-router-dom|@remix-run\/router|scheduler|use-sync-external-store|react-is|prop-types|loose-envify|object-assign)\//.test(
              norm
            )
          ) {
            return 'vendor-react';
          }

          // 6. Remaining lightweight shared utilities (axios, swr, zustand, clsx, etc.)
          return 'vendor-utils';
        },
      },
    },
  },
})
