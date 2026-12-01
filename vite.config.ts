import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import type { Plugin } from 'vite';

const BUILD_TIMESTAMP = new Date().toISOString();
const BUILD_ID =
  process.env.VITE_APP_BUILD_ID ||
  (process.env.GITHUB_SHA
    ? `${process.env.GITHUB_SHA.slice(0, 7)}-${Date.now().toString(36)}`
    : `local-${Date.now().toString(36)}`);

function emitVersionManifestPlugin(): Plugin {
  const payload = JSON.stringify(
    { buildId: BUILD_ID, builtAt: BUILD_TIMESTAMP },
    null,
    2,
  );
  return {
    name: 'chef-knight-version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  define: {
    __APP_BUILD_ID__: JSON.stringify(BUILD_ID),
    __APP_BUILT_AT__: JSON.stringify(BUILD_TIMESTAMP),
  },
  plugins: [react(), tailwindcss(), emitVersionManifestPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
