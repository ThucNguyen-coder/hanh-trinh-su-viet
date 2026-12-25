/** Byte order mark that some Windows editors put at the start of a file. */
export const BOM = String.fromCharCode(0xfeff);

/**
 * Split a T-SQL script into batches on `GO` separator lines, the same way
 * sqlcmd and SSMS do. `GO` is not T-SQL: the driver cannot execute it, and
 * statements like CREATE PROCEDURE must start their own batch.
 *
 * Only a line that contains nothing but `GO` (any case, optional surrounding
 * whitespace and optional trailing `-- comment`) is a separator.
 */
export function splitSqlBatches(script: string): string[] {
  const batches: string[] = [];
  let current: string[] = [];
  const text = script.startsWith(BOM) ? script.slice(BOM.length) : script;

  for (const line of text.split(/\r?\n/)) {
    if (/^\s*go\s*(--.*)?$/i.test(line)) {
      pushBatch(batches, current);
      current = [];
    } else {
      current.push(line);
    }
  }
  pushBatch(batches, current);
  return batches;
}

function pushBatch(batches: string[], lines: string[]): void {
  const batch = lines.join('\n').trim();
  if (batch.length > 0 && !isOnlyComments(batch)) batches.push(batch);
}

function isOnlyComments(batch: string): boolean {
  return batch
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .every((line) => line.trim() === '' || line.trim().startsWith('--'));
}
