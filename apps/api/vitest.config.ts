import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC is needed because Vitest's default transformer (esbuild) does not emit
// decorator metadata, which NestJS dependency injection relies on.
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.test.ts'],
    // Integration tests need a real SQL Server: run them with `npm run test:db`.
    exclude: ['test/**/*.integration.test.ts', '**/node_modules/**'],
    environment: 'node',
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
