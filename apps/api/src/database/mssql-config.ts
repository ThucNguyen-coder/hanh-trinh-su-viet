import { connect, type Socket } from 'node:net';
import type { config as MssqlConfig } from 'mssql';
import type { Env } from '../config/env.js';

function connectPipe(path: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect(path);
    socket.once('error', reject);
    socket.once('connect', () => {
      socket.off('error', reject);
      resolve(socket);
    });
  });
}

/** `migration` uses the schema owner; `runtime` the EXECUTE-only account (NFR-04). */
export function toMssqlConfig(env: Env, account: 'runtime' | 'migration' = 'runtime'): MssqlConfig {
  const owner = account === 'migration' && env.DB_MIGRATION_USER;
  const pipe = env.DB_PIPE;
  return {
    server: env.DB_SERVER,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: owner ? env.DB_MIGRATION_USER : env.DB_USER,
    password: owner ? env.DB_MIGRATION_PASSWORD : env.DB_PASSWORD,
    options: {
      encrypt: env.DB_ENCRYPT,
      trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE,
      ...(pipe ? { connector: () => connectPipe(pipe) } : {}),
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30_000 },
  };
}
