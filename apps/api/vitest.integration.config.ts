import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/** Needs a real SQL Server configured in apps/api/.env.test: `npm run test:db`. */
export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    globalSetup: ['test/integration/global-setup.ts'],
    environment: 'node',
    // Every file uses the same database.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 40_000,
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
