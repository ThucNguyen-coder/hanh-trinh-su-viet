import type { MigrationFile, ProcedureFile } from './migration-files.js';
import { splitSqlBatches } from './sql-batches.js';

export interface AppliedMigration {
  version: number;
  name: string;
  checksum: string;
}

/**
 * What the migrator needs from the database. Kept as an interface so the
 * ordering and safety rules can be unit-tested without a real SQL Server.
 */
export interface MigrationExecutor {
  ensureHistoryTable(): Promise<void>;
  listApplied(): Promise<AppliedMigration[]>;
  /** Run batches and record (or remove) the history row in ONE transaction. */
  applyInTransaction(
    batches: string[],
    record:
      { action: 'insert'; migration: AppliedMigration } | { action: 'delete'; version: number },
  ): Promise<void>;
  runBatches(batches: string[]): Promise<void>;
}

export interface MigrationStatus {
  version: number;
  name: string;
  state: 'applied' | 'pending';
}

export class Migrator {
  constructor(
    private readonly executor: MigrationExecutor,
    private readonly migrations: MigrationFile[],
    private readonly procedures: ProcedureFile[],
    private readonly log: (message: string) => void = () => undefined,
  ) {}

  /** Apply all pending migrations in order, then (re)create every procedure. */
  async up(): Promise<number> {
    await this.executor.ensureHistoryTable();
    const applied = await this.verifiedApplied();
    const appliedVersions = new Set(applied.map((m) => m.version));

    let count = 0;
    for (const migration of this.migrations) {
      if (appliedVersions.has(migration.version)) continue;
      this.log(`Applying ${label(migration)}`);
      await this.executor.applyInTransaction(splitSqlBatches(migration.up), {
        action: 'insert',
        migration: {
          version: migration.version,
          name: migration.name,
          checksum: migration.checksum,
        },
      });
      count += 1;
    }

    for (const procedure of this.procedures) {
      this.log(`Creating or altering ${procedure.name}`);
      await this.executor.runBatches(splitSqlBatches(procedure.sql));
    }
    return count;
  }

  /** Roll back the most recent `steps` applied migrations. */
  async down(steps = 1): Promise<number> {
    if (!Number.isInteger(steps) || steps < 1) throw new Error('steps must be a positive integer');
    await this.executor.ensureHistoryTable();
    const applied = await this.verifiedApplied();
    const toRevert = [...applied].sort((a, b) => b.version - a.version).slice(0, steps);

    for (const record of toRevert) {
      const migration = this.findFile(record.version);
      this.log(`Reverting ${label(migration)}`);
      await this.executor.applyInTransaction(splitSqlBatches(migration.down), {
        action: 'delete',
        version: migration.version,
      });
    }
    return toRevert.length;
  }

  async status(): Promise<MigrationStatus[]> {
    await this.executor.ensureHistoryTable();
    const applied = new Set((await this.verifiedApplied()).map((m) => m.version));
    return this.migrations.map((m) => ({
      version: m.version,
      name: m.name,
      state: applied.has(m.version) ? 'applied' : 'pending',
    }));
  }

  /**
   * An applied migration must still exist with the same content: editing it
   * would make databases that already ran it silently differ from new ones.
   */
  private async verifiedApplied(): Promise<AppliedMigration[]> {
    const applied = await this.executor.listApplied();
    for (const record of applied) {
      const file = this.findFile(record.version);
      if (file.checksum !== record.checksum) {
        throw new Error(
          `${label(file)} was modified after it was applied. ` +
            'Create a new migration instead of editing an applied one.',
        );
      }
    }
    return applied;
  }

  private findFile(version: number): MigrationFile {
    const file = this.migrations.find((m) => m.version === version);
    if (!file) {
      throw new Error(`Migration ${version} is recorded in the database but its file is missing`);
    }
    return file;
  }
}

function label(m: { version: number; name: string }): string {
  return `${String(m.version).padStart(4, '0')}_${m.name}`;
}
