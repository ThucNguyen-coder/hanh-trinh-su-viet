import sql from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toMssqlConfig } from '../../src/database/mssql-config.js';
import { testEnv } from './env.js';
import { API, Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await Harness.start();
});
afterAll(() => h?.stop());

describe('database scripts', () => {
  it('NFR-09: every table of the SRS exists after running the scripts', async () => {
    const rows = await h.rows<{ name: string }>('SELECT name FROM sys.tables');
    expect(rows.map((r) => r.name)).toEqual(
      expect.arrayContaining([
        'Users',
        'EmailTokens',
        'Chapters',
        'Assets',
        'Scenes',
        'DialogueLines',
        'ChoicePoints',
        'Options',
        'Endings',
        'Sources',
        'ContentSources',
        'Progress',
        'ChoiceLogs',
        'PublishLogs',
        'Feedbacks',
      ]),
    );
  });

  it('health reports the schema version', async () => {
    const res = await h.client().get(`${API}/health`).expect(200);
    expect(res.body.database.schemaVersion).toBeGreaterThanOrEqual(10);
  });

  it('NFR-04: the runtime role may run procedures but cannot touch tables', async () => {
    // A connection of its own: a denied statement can leave it impersonating the probe user.
    const asRuntime = async (statement: string) => {
      const pool = await new sql.ConnectionPool(toMssqlConfig(testEnv(), 'migration')).connect();
      const transaction = pool.transaction();
      try {
        await transaction.begin();
        await transaction.request().batch(`
          CREATE USER runtime_probe WITHOUT LOGIN;
          ALTER ROLE su_viet_runtime ADD MEMBER runtime_probe;`);
        await transaction
          .request()
          .batch(`EXECUTE AS USER = 'runtime_probe'; ${statement} REVERT;`);
      } finally {
        await transaction.rollback().catch(() => undefined);
        await pool.close();
      }
    };
    await asRuntime('EXEC dbo.usp_Play_ListChapters;');
    await expect(asRuntime('SELECT * FROM dbo.Users;')).rejects.toThrow(/permission was denied/);
    await expect(asRuntime('DELETE dbo.ChoiceLogs;')).rejects.toThrow(/permission was denied/);
    await expect(asRuntime('CREATE TABLE dbo.X (a INT);')).rejects.toThrow(/permission denied/i);
  });

  it('BR-10 and US-62: the tables themselves refuse impossible content', async () => {
    await expect(
      h.rows(
        "INSERT dbo.Chapters (Title, Description, Era, SortOrder, Visibility) VALUES (N'a', N'b', N'c', 1, 'open')",
      ),
    ).rejects.toThrow(/CK_Chapters_OpenNeedsPublished/);
  });
});
