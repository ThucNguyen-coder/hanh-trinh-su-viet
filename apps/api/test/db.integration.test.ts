import 'reflect-metadata';
import { existsSync } from 'node:fs';
import sql from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnv, type Env } from '../src/config/env.js';
import { DatabaseService } from '../src/database/database.service.js';
import {
  loadMigrationFiles,
  loadProcedureFiles,
} from '../src/database/migrations/migration-files.js';
import { Migrator } from '../src/database/migrations/migrator.js';
import { MssqlMigrationExecutor } from '../src/database/migrations/mssql-executor.js';
import { MIGRATIONS_DIR, PROCEDURES_DIR } from '../src/database/migrations/paths.js';
import { toMssqlConfig } from '../src/database/mssql-config.js';

/**
 * Runs against a REAL SQL Server database configured in apps/api/.env.test.
 * It drops and recreates every table, so it refuses to run unless the
 * database name ends with "_test".
 */
const ENV_FILE = process.env.ENV_FILE ?? '.env.test';
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
const env: Env = loadEnv();
if (!env.DB_NAME.endsWith('_test')) {
  throw new Error(
    `Refusing to run destructive tests on "${env.DB_NAME}": name must end with _test`,
  );
}

const TABLES = ['card_sources', 'cards', 'chapters', 'eras', 'sources', 'users'];

describe('database migrations (integration)', () => {
  let pool: sql.ConnectionPool;
  let migrator: Migrator;

  const tableNames = async () =>
    (
      await pool
        .request()
        .query<{ name: string }>("SELECT name FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo')")
    ).recordset
      .map((r) => r.name)
      .filter((name) => TABLES.includes(name))
      .sort();

  beforeAll(async () => {
    pool = await new sql.ConnectionPool(toMssqlConfig(env)).connect();
    const migrations = loadMigrationFiles(MIGRATIONS_DIR);
    migrator = new Migrator(
      new MssqlMigrationExecutor(pool),
      migrations,
      loadProcedureFiles(PROCEDURES_DIR),
    );
    await migrator.down(migrations.length); // start from an empty schema
  });

  afterAll(async () => {
    await pool?.close();
  });

  it('up creates every table and records the version', async () => {
    expect(await migrator.up()).toBe(1);
    expect(await tableNames()).toEqual([...TABLES].sort());
    expect(await migrator.status()).toEqual([
      { version: 1, name: 'initial_schema', state: 'applied' },
    ]);
  });

  it('up is safe to run again', async () => {
    expect(await migrator.up()).toBe(0);
    expect(await tableNames()).toEqual([...TABLES].sort());
  });

  it('every table has created_at and updated_at', async () => {
    const rows = (
      await pool.request().query<{ table_name: string; columns: number }>(`
        SELECT t.name AS table_name, COUNT(c.name) AS columns
        FROM sys.tables t
        LEFT JOIN sys.columns c
          ON c.object_id = t.object_id AND c.name IN ('created_at', 'updated_at')
        WHERE t.name IN (${TABLES.map((t) => `'${t}'`).join(',')})
        GROUP BY t.name`)
    ).recordset;
    expect(rows).toHaveLength(TABLES.length);
    rows.forEach((row) => expect(row.columns, row.table_name).toBe(2));
  });

  it('constraints reject invalid data', async () => {
    const insertEra = (slug: string, start: number, end: number, order: number) =>
      pool
        .request()
        .input('slug', slug)
        .input('start', start)
        .input('end', end)
        .input('order', order)
        .query(
          `INSERT INTO dbo.eras (slug, name, start_year, end_year, sort_order) VALUES (@slug, N'Test', @start, @end, @order)`,
        );

    await insertEra('test-era', 900, 1000, 1);
    await expect(insertEra('bad-years', 1000, 900, 2)).rejects.toThrow(/ck_eras_years/);
    await expect(insertEra('test-era', 900, 1000, 3)).rejects.toThrow(/uq_eras_slug/);

    const insertChapter = (config: string | null, mechanic: string | null) =>
      pool.request().input('config', config).input('mechanic', mechanic).query(`
          INSERT INTO dbo.chapters (slug, era_id, title, year_start, year_end, mechanic, mechanic_config)
          SELECT 'ch-' + CAST(NEWID() AS VARCHAR(36)), id, N'Test', 938, 938, @mechanic, @config
          FROM dbo.eras WHERE slug = 'test-era'`);

    await insertChapter('{"tideCycleSeconds":120}', 'tidal_ambush');
    await insertChapter(null, null);
    await expect(insertChapter('not json', 'tidal_ambush')).rejects.toThrow(
      /ck_chapters_mechanic_config/,
    );
    await expect(insertChapter(null, 'tidal_ambush')).rejects.toThrow(/ck_chapters_mechanic_pair/);

    await expect(
      pool
        .request()
        .query(
          "INSERT INTO dbo.users (email, password_hash, display_name, role) VALUES ('a@b.vn', 'x', N'A', 'superuser')",
        ),
    ).rejects.toThrow(/ck_users_role/);
  });

  it('a new card defaults to needs_verification = 1 and status draft', async () => {
    const result = await pool.request().query<{ needs_verification: boolean; status: string }>(`
      INSERT INTO dbo.cards (slug, chapter_id, type, title, body)
      OUTPUT inserted.needs_verification, inserted.status
      SELECT TOP 1 'test-card', id, 'event', N'Thẻ thử', N'Nội dung' FROM dbo.chapters`);
    expect(result.recordset[0]).toEqual({ needs_verification: true, status: 'draft' });
  });

  it('DatabaseService calls usp_health_check through the stored procedure path', async () => {
    const service = new DatabaseService(env);
    await service.onModuleInit();
    try {
      const [row] = await service.callProcedure<{ ok: boolean; schema_version: number }>(
        'usp_health_check',
      );
      expect(row).toMatchObject({ ok: true, schema_version: 1 });
    } finally {
      await service.onModuleDestroy();
    }
  });

  it('down removes every table, and up rebuilds them', async () => {
    expect(await migrator.down()).toBe(1);
    expect(await tableNames()).toEqual([]);
    expect(await migrator.up()).toBe(1);
    expect(await tableNames()).toEqual([...TABLES].sort());
  });
});
