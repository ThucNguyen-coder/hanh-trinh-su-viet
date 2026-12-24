import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * SQL scripts live in apps/api/db, outside src, so the same files are used
 * whether the code runs from src (tests) or dist (production).
 * Both src/database/migrations and dist/database/migrations are 3 levels below apps/api.
 */
const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export const MIGRATIONS_DIR = resolve(apiRoot, 'db', 'migrations');
export const PROCEDURES_DIR = resolve(apiRoot, 'db', 'procedures');
