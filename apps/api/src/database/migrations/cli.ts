import { existsSync } from 'node:fs';
import sql from 'mssql';
import { loadEnv } from '../../config/env.js';
import { toMssqlConfig } from '../mssql-config.js';
import { loadMigrationFiles, loadProcedureFiles } from './migration-files.js';
import { Migrator } from './migrator.js';
import { MssqlMigrationExecutor } from './mssql-executor.js';
import { MIGRATIONS_DIR, PROCEDURES_DIR } from './paths.js';

const USAGE = 'Usage: db <up | down [steps] | status>';

async function main(): Promise<void> {
  const [command, stepsArg] = process.argv.slice(2);
  if (command !== 'up' && command !== 'down' && command !== 'status') {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const envFile = process.env.ENV_FILE ?? '.env';
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const env = loadEnv();

  const pool = await new sql.ConnectionPool(toMssqlConfig(env)).connect();
  try {
    const migrator = new Migrator(
      new MssqlMigrationExecutor(pool),
      loadMigrationFiles(MIGRATIONS_DIR),
      loadProcedureFiles(PROCEDURES_DIR),
      (message) => console.log(message),
    );

    if (command === 'up') {
      const count = await migrator.up();
      console.log(`Done: ${count} migration(s) applied on ${env.DB_NAME}.`);
    } else if (command === 'down') {
      const count = await migrator.down(stepsArg === undefined ? 1 : Number(stepsArg));
      console.log(`Done: ${count} migration(s) reverted on ${env.DB_NAME}.`);
    } else {
      for (const row of await migrator.status()) {
        console.log(`${String(row.version).padStart(4, '0')}_${row.name}  ${row.state}`);
      }
    }
  } finally {
    await pool.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
