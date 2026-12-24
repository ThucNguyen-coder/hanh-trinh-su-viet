import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface MigrationFile {
  version: number;
  name: string;
  up: string;
  down: string;
  /** sha256 of the up script, to detect edits to an already-applied migration. */
  checksum: string;
}

export interface ProcedureFile {
  name: string;
  sql: string;
}

const MIGRATION_PATTERN = /^(\d{4})_([a-z0-9_]+)\.(up|down)\.sql$/;
const PROCEDURE_PATTERN = /^(usp_[a-z0-9_]+)\.sql$/;

export function checksumOf(sql: string): string {
  // Normalize line endings so a CRLF checkout does not look like an edit.
  return createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
}

/**
 * Read `NNNN_name.up.sql` / `NNNN_name.down.sql` pairs from a directory.
 * Every migration must have both scripts, and versions must be unique.
 */
export function loadMigrationFiles(dir: string): MigrationFile[] {
  const parts = new Map<number, { name: string; up?: string; down?: string }>();

  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith('.sql')) continue;
    const match = MIGRATION_PATTERN.exec(file);
    if (!match) {
      throw new Error(`Invalid migration file name "${file}": expected NNNN_name.up.sql`);
    }
    const [, versionText, name, direction] = match as unknown as [string, string, string, string];
    const version = Number(versionText);
    const entry = parts.get(version) ?? { name };
    if (entry.name !== name) {
      throw new Error(`Migration version ${versionText} is used by "${entry.name}" and "${name}"`);
    }
    const sql = readFileSync(join(dir, file), 'utf8');
    if (direction === 'up') entry.up = sql;
    else entry.down = sql;
    parts.set(version, entry);
  }

  return [...parts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([version, entry]) => {
      if (entry.up === undefined || entry.down === undefined) {
        const missing = entry.up === undefined ? 'up' : 'down';
        throw new Error(`Migration ${version} "${entry.name}" is missing its ${missing} script`);
      }
      return {
        version,
        name: entry.name,
        up: entry.up,
        down: entry.down,
        checksum: checksumOf(entry.up),
      };
    });
}

/** Read `usp_*.sql` stored procedure scripts (each uses CREATE OR ALTER). */
export function loadProcedureFiles(dir: string): ProcedureFile[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => {
      const match = PROCEDURE_PATTERN.exec(file);
      if (!match) {
        throw new Error(`Invalid procedure file name "${file}": expected usp_name.sql`);
      }
      return { name: match[1] as string, sql: readFileSync(join(dir, file), 'utf8') };
    });
}
