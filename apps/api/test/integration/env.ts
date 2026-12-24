import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEnv, type Env } from '../../src/config/env.js';

/** These tests erase every table, so they refuse any database not named *_test. */
export function testEnv(): Env {
  const file = process.env.ENV_FILE ?? '.env.test';
  if (existsSync(file)) process.loadEnvFile(file);
  const temp = join(tmpdir(), 'svh-integration');
  const env = loadEnv({
    ...process.env,
    UPLOAD_DIR: join(temp, 'uploads'),
    LOG_DIR: join(temp, 'logs'),
  });
  if (!env.DB_NAME.endsWith('_test')) {
    throw new Error(`Refusing to erase "${env.DB_NAME}": the name must end with _test`);
  }
  return env;
}
