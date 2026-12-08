import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import type { ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';

// In development the API runs separately; Vite forwards API calls to it so the app stays same-origin,
// exactly like docker/nginx.conf does in production.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:4200';

const proxy: Record<string, string | ProxyOptions> = {
  '/v1': apiTarget,
  '/docs': apiTarget,
  '/healthz': apiTarget,
  '^/issuers/[^/]+/did\\.json$': apiTarget,
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // One .env for the whole repository; only VITE_* variables reach the browser bundle.
  envDir: fileURLToPath(new URL('../..', import.meta.url)),
  resolve: {
    alias: {
      // Build from the core sources: no separate build step, and the browser runs the same verifier as the API.
      '@credseal/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)),
    },
  },
  server: { port: 5273, strictPort: true, proxy },
  preview: { port: 4273, proxy },
  // The entry chunk is React, the router and the in-browser verifier (@noble Ed25519 + SHA-256), about
  // 180 kB gzipped; the issuer console is split into per-page chunks loaded on demand.
  build: { sourcemap: true, target: 'es2022', chunkSizeWarningLimit: 600 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
