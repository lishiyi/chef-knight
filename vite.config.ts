import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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

/** Computes deterministic 8-char SHA-256 content hashes for all static media under public/assets/. */
function computePublicAssetHashes(): Record<string, string> {
  const publicDir = fileURLToPath(new URL('./public', import.meta.url));
  const assetsDir = path.join(publicDir, 'assets');
  const hashes: Record<string, string> = {};
  if (!fs.existsSync(assetsDir)) return hashes;

  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(publicDir, full).replace(/\\/g, '/');
        const buf = fs.readFileSync(full);
        hashes[rel] = crypto
          .createHash('sha256')
          .update(buf)
          .digest('hex')
          .slice(0, 8);
      }
    }
  };
  walk(assetsDir);
  return hashes;
}

function emitVersionManifestPlugin(): Plugin {
  return {
    name: 'chef-knight-version-manifest',
    generateBundle(_options, bundle) {
      const assetHashes = computePublicAssetHashes();
      const allChunks = Object.keys(bundle)
        .filter((fileName) => /\.(?:js|css)$/i.test(fileName))
        .sort();
      const chunks = allChunks.filter((fileName) => !/(?:^|\/)debug-tools-/i.test(fileName));
      const payload = JSON.stringify(
        {
          buildId: BUILD_ID,
          builtAt: BUILD_TIMESTAMP,
          chunks,
          assetHashes,
        },
        null,
        2,
      );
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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/src/data/') || id.includes('/src/config/')) {
            return 'game-data';
          }
          if (id.includes('/src/game/render/')) {
            return 'game-render';
          }
          if (id.includes('/src/game/systems/')) {
            return 'game-systems';
          }
          if (
            (id.includes('/src/debug/') && !id.includes('/src/debug/debugGate')) ||
            id.includes('/src/game/core/GameEngineDebugAdapter')
          ) {
            return 'debug-tools';
          }
          if (
            id.includes('/src/game/core/index') ||
            id.includes('/src/game/core/GameEngine') ||
            id.includes('/src/game/core/KitchenController') ||
            id.includes('/src/game/core/DungeonSessionController') ||
            id.includes('/src/game/core/SnapshotBuilder')
          ) {
            return 'game-engine';
          }
          if (id.includes('/src/game/')) {
            return 'game-foundation';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
