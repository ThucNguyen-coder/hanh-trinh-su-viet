import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

// Own ports and the su_viet_test database, so a running dev server is not touched.
const API_PORT = 4100;
const WEB_PORT = 3100;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const API_DIR = resolve(import.meta.dirname, '../api');

// Shared with the test files, which run in processes started from this one.
process.env.SEED_PASSWORD = process.env.E2E_PASSWORD ??= randomBytes(12).toString('hex');
process.env.E2E_OUTBOX ??= resolve(API_DIR, 'node_modules/.cache/e2e-outbox');

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 3,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: WEB_URL,
    locale: 'vi-VN',
    screenshot: 'only-on-failure',
    // Browsers installed on the computer (NFR-03); nothing is downloaded.
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  projects: [
    { name: 'chrome', use: { channel: 'chrome' } },
    { name: 'edge', use: { channel: 'msedge' }, grep: /@smoke/ },
  ],
  webServer: [
    {
      command: 'node e2e/api-server.mjs',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      timeout: 90_000,
      reuseExistingServer: process.env.E2E_REUSE === '1',
      env: {
        PORT: String(API_PORT),
        CORS_ORIGINS: WEB_URL,
        WEB_URL,
        MAIL_OUTBOX_DIR: process.env.E2E_OUTBOX,
      },
    },
    {
      command: `npx next build && npx next start -p ${WEB_PORT}`,
      url: WEB_URL,
      timeout: 180_000,
      reuseExistingServer: process.env.E2E_REUSE === '1',
      env: { API_URL: `http://localhost:${API_PORT}`, NEXT_DIST_DIR: '.next/e2e' },
    },
  ],
});
