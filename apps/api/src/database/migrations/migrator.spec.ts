import { describe, expect, it } from 'vitest';
import { checksumOf, type MigrationFile } from './migration-files.js';
import { Migrator, type AppliedMigration, type MigrationExecutor } from './migrator.js';

/** In-memory executor recording what the migrator asked the database to do. */
class FakeExecutor implements MigrationExecutor {
  applied: AppliedMigration[] = [];
  executed: string[] = [];
  failOn?: string;

  async ensureHistoryTable() {}
  async listApplied() {
    return [...this.applied];
  }
  async applyInTransaction(
    batches: string[],
    record:
      { action: 'insert'; migration: AppliedMigration } | { action: 'delete'; version: number },
  ) {
    if (this.failOn && batches.includes(this.failOn)) throw new Error('boom');
    this.executed.push(...batches);
    if (record.action === 'insert') this.applied.push(record.migration);
    else this.applied = this.applied.filter((m) => m.version !== record.version);
  }
  async runBatches(batches: string[]) {
    this.executed.push(...batches);
  }
}

const migration = (version: number, up: string, down: string): MigrationFile => ({
  version,
  name: `m${version}`,
  up,
  down,
  checksum: checksumOf(up),
});

const files = [migration(1, 'UP1', 'DOWN1'), migration(2, 'UP2', 'DOWN2')];
const procedures = [{ name: 'usp_x', sql: 'CREATE OR ALTER PROCEDURE dbo.usp_x AS SELECT 1;' }];

describe('Migrator', () => {
  it('applies pending migrations in order, then procedures', async () => {
    const db = new FakeExecutor();
    expect(await new Migrator(db, files, procedures).up()).toBe(2);
    expect(db.executed).toEqual(['UP1', 'UP2', procedures[0]?.sql]);
    expect(db.applied.map((m) => m.version)).toEqual([1, 2]);
  });

  it('is safe to run up twice: the second run applies nothing new', async () => {
    const db = new FakeExecutor();
    const migrator = new Migrator(db, files, procedures);
    await migrator.up();
    db.executed = [];
    expect(await migrator.up()).toBe(0);
    expect(db.executed).toEqual([procedures[0]?.sql]);
  });

  it('rolls back the latest migrations first', async () => {
    const db = new FakeExecutor();
    const migrator = new Migrator(db, files, []);
    await migrator.up();
    db.executed = [];
    expect(await migrator.down(2)).toBe(2);
    expect(db.executed).toEqual(['DOWN2', 'DOWN1']);
    expect(db.applied).toEqual([]);
  });

  it('down with nothing applied is a no-op', async () => {
    expect(await new Migrator(new FakeExecutor(), files, []).down()).toBe(0);
  });

  it('rejects an invalid step count', async () => {
    await expect(new Migrator(new FakeExecutor(), files, []).down(0)).rejects.toThrow(/positive/);
  });

  it('refuses to run when an applied migration was edited', async () => {
    const db = new FakeExecutor();
    db.applied = [{ version: 1, name: 'm1', checksum: checksumOf('OLD') }];
    await expect(new Migrator(db, files, []).up()).rejects.toThrow(/modified after it was applied/);
  });

  it('refuses to run when an applied migration file is missing', async () => {
    const db = new FakeExecutor();
    db.applied = [{ version: 9, name: 'gone', checksum: 'x' }];
    await expect(new Migrator(db, files, []).status()).rejects.toThrow(/file is missing/);
  });

  it('stops at a failing migration and keeps earlier ones applied', async () => {
    const db = new FakeExecutor();
    db.failOn = 'UP2';
    await expect(new Migrator(db, files, []).up()).rejects.toThrow('boom');
    expect(db.applied.map((m) => m.version)).toEqual([1]);
  });

  it('reports status per migration', async () => {
    const db = new FakeExecutor();
    db.applied = [{ version: 1, name: 'm1', checksum: checksumOf('UP1') }];
    expect(await new Migrator(db, files, []).status()).toEqual([
      { version: 1, name: 'm1', state: 'applied' },
      { version: 2, name: 'm2', state: 'pending' },
    ]);
  });
});
