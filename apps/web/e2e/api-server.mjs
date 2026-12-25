// Starts the API for the browser tests on a freshly built and seeded test database.
import { execFileSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

const cwd = resolve(import.meta.dirname, '../../api');
process.loadEnvFile(resolve(cwd, '.env.test'));
if (!process.env.DB_NAME?.endsWith('_test')) {
  throw new Error('Refusing to erase a database whose name does not end with _test');
}
const cache = resolve(cwd, 'node_modules/.cache');
const env = {
  ...process.env,
  ENV_FILE: '.env.test',
  UPLOAD_DIR: resolve(cache, 'e2e-uploads'),
  LOG_DIR: resolve(cache, 'e2e-logs'),
};
const run = (...args) =>
  execFileSync(process.execPath, args, { cwd, env, stdio: ['ignore', 'ignore', 'inherit'] });

for (const dir of [env.MAIL_OUTBOX_DIR, env.UPLOAD_DIR, env.LOG_DIR]) {
  rmSync(dir, { recursive: true, force: true });
}
run(resolve(cwd, '../../node_modules/typescript/bin/tsc'), '-p', 'tsconfig.build.json');
run('dist/database/migrations/cli.js', 'down', '999');
run('dist/database/migrations/cli.js', 'up');
run('dist/seed/cli.js');
const server = spawn(process.execPath, ['dist/main.js'], { cwd, env, stdio: 'inherit' });
server.on('exit', (code) => process.exit(code ?? 1));
process.on('SIGTERM', () => server.kill());
