import { rmSync } from 'node:fs';
import sql from 'mssql';
import { loadMigrationFiles } from '../../src/database/migrations/migration-files.js';
import { Migrator } from '../../src/database/migrations/migrator.js';
import { MssqlMigrationExecutor } from '../../src/database/migrations/mssql-executor.js';
import { MIGRATIONS_DIR } from '../../src/database/migrations/paths.js';
import { toMssqlConfig } from '../../src/database/mssql-config.js';
import { testEnv } from './env.js';

/** Rebuilds the test database from the scripts once per run: down to empty, then up. */
export default async function setup(): Promise<void> {
  const env = testEnv();
  for (const dir of [env.MAIL_OUTBOX_DIR, env.UPLOAD_DIR, env.LOG_DIR]) {
    rmSync(dir, { recursive: true, force: true });
  }
  const pool = await new sql.ConnectionPool(toMssqlConfig(env, 'migration')).connect();
  try {
    const migrations = loadMigrationFiles(MIGRATIONS_DIR);
    const migrator = new Migrator(new MssqlMigrationExecutor(pool), migrations);
    await migrator.down(migrations.length);
    const applied = await migrator.up();
    if (applied !== migrations.length) throw new Error('Not every migration was applied');
  } finally {
    await pool.close();
  }
}
