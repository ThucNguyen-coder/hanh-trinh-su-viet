import sql from 'mssql';
import type { AppliedMigration, MigrationExecutor } from './migrator.js';

const HISTORY_TABLE_SQL = `
IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.schema_migrations (
    version    INT           NOT NULL CONSTRAINT pk_schema_migrations PRIMARY KEY,
    name       NVARCHAR(200) NOT NULL,
    checksum   CHAR(64)      NOT NULL,
    applied_at DATETIME2(3)  NOT NULL CONSTRAINT df_schema_migrations_applied_at DEFAULT SYSUTCDATETIME()
  );
END`;

/**
 * Migration-only executor. This is the ONE place allowed to run raw SQL
 * batches; application code must go through DatabaseService (procedures only).
 */
export class MssqlMigrationExecutor implements MigrationExecutor {
  constructor(private readonly pool: sql.ConnectionPool) {}

  async ensureHistoryTable(): Promise<void> {
    await this.pool.request().batch(HISTORY_TABLE_SQL);
  }

  async listApplied(): Promise<AppliedMigration[]> {
    const result = await this.pool
      .request()
      .query<AppliedMigration>(
        'SELECT version, name, checksum FROM dbo.schema_migrations ORDER BY version',
      );
    return result.recordset.map((row) => ({ ...row, checksum: row.checksum.trim() }));
  }

  async applyInTransaction(
    batches: string[],
    record:
      { action: 'insert'; migration: AppliedMigration } | { action: 'delete'; version: number },
  ): Promise<void> {
    const transaction = new sql.Transaction(this.pool);
    await transaction.begin();
    try {
      for (const batch of batches) {
        await new sql.Request(transaction).batch(batch);
      }
      const request = new sql.Request(transaction);
      if (record.action === 'insert') {
        await request
          .input('version', sql.Int, record.migration.version)
          .input('name', sql.NVarChar(200), record.migration.name)
          .input('checksum', sql.Char(64), record.migration.checksum)
          .query(
            'INSERT INTO dbo.schema_migrations (version, name, checksum) VALUES (@version, @name, @checksum)',
          );
      } else {
        await request
          .input('version', sql.Int, record.version)
          .query('DELETE FROM dbo.schema_migrations WHERE version = @version');
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback().catch(() => undefined);
      throw error;
    }
  }

  async runBatches(batches: string[]): Promise<void> {
    for (const batch of batches) {
      await this.pool.request().batch(batch);
    }
  }
}
