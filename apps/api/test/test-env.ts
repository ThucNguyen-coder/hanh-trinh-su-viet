import { loadEnv, type Env } from '../src/config/env.js';

/** A valid env for tests that never open a real database connection. */
export function fakeEnv(overrides: NodeJS.ProcessEnv = {}): Env {
  return loadEnv({
    NODE_ENV: 'test',
    DB_NAME: 'su_viet_fake',
    DB_USER: 'fake_user',
    DB_PASSWORD: 'fake_password',
    JWT_SECRET: 'fake-secret-for-tests-only-0123456789',
    LOG_DIR: 'node_modules/.cache/test-logs',
    ...overrides,
  });
}
