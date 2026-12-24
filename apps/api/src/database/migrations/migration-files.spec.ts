import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checksumOf, loadMigrationFiles, loadProcedureFiles } from './migration-files.js';
import { MIGRATIONS_DIR, PROCEDURES_DIR } from './paths.js';

describe('loadMigrationFiles', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'migrations-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const write = (name: string, content = 'SELECT 1;') => writeFileSync(join(dir, name), content);

  it('pairs up/down scripts and sorts by version', () => {
    write('0002_second.up.sql', 'B');
    write('0002_second.down.sql');
    write('0001_first.up.sql', 'A');
    write('0001_first.down.sql');
    const files = loadMigrationFiles(dir);
    expect(files.map((f) => f.version)).toEqual([1, 2]);
    expect(files[0]?.name).toBe('first');
    expect(files[0]?.checksum).toBe(checksumOf('A'));
  });

  it('rejects a migration without a down script', () => {
    write('0001_first.up.sql');
    expect(() => loadMigrationFiles(dir)).toThrow(/missing its down script/);
  });

  it('rejects two names sharing one version', () => {
    write('0001_first.up.sql');
    write('0001_other.down.sql');
    expect(() => loadMigrationFiles(dir)).toThrow(/used by/);
  });

  it('rejects badly named files', () => {
    write('1_first.sql');
    expect(() => loadMigrationFiles(dir)).toThrow(/Invalid migration file name/);
  });

  it('ignores line-ending differences in the checksum', () => {
    expect(checksumOf('A\r\nB')).toBe(checksumOf('A\nB'));
  });
});

describe('repository SQL scripts', () => {
  it('every migration in apps/api/db/migrations is well formed', () => {
    const files = loadMigrationFiles(MIGRATIONS_DIR);
    expect(files.length).toBeGreaterThan(0);
    files.forEach((file, index) => expect(file.version).toBe(index + 1));
  });

  it('every procedure uses CREATE OR ALTER so it can be re-applied', () => {
    for (const procedure of loadProcedureFiles(PROCEDURES_DIR)) {
      expect(procedure.sql).toMatch(
        new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${procedure.name}\\b`, 'i'),
      );
    }
  });
});
