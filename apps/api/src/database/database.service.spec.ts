import { describe, expect, it } from 'vitest';
import { fakeEnv } from '../../test/test-env.js';
import { DatabaseService } from './database.service.js';

describe('DatabaseService guards (no connection needed)', () => {
  const service = new DatabaseService(fakeEnv());

  it.each(['usp_x; DROP TABLE users', 'sp_who', 'USP_UPPER', 'dbo.usp_x', ''])(
    'rejects procedure name %j',
    async (name) => {
      await expect(service.call(name)).rejects.toThrow(/Invalid stored procedure name/);
    },
  );

  it('rejects a call before the pool is connected', async () => {
    await expect(service.call('usp_Health_Check')).rejects.toThrow(/not connected/);
  });

  it('rejects an unsafe parameter name', async () => {
    const pool = { request: () => ({ input: () => undefined }) };
    Object.assign(service, { pool });
    await expect(service.call('usp_X', { 'a; --': 1 })).rejects.toThrow(/Invalid parameter name/);
  });
});
