import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const rawBasePath = process.env.VITE_BASE_PATH ?? '/';
const normalizedBase = rawBasePath.endsWith('/') ? rawBasePath : `${rawBasePath}/`;
const port = Number(process.env.PLAYWRIGHT_PORT ?? 4173);
const baseURL = `http://127.0.0.1:${port}${normalizedBase}`;

const systemChrome =
  process.env.PLAYWRIGHT_CHROME ||
  ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) =>
    fs.existsSync(p),
  );

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  fullyParallel: true,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    headless: true,
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions:
      !process.env.CI && systemChrome
        ? { executablePath: systemChrome, args: ['--disable-dev-shm-usage'] }
        : { args: ['--disable-dev-shm-usage'] },
  },
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
