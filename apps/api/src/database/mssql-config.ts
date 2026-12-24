import type { config as MssqlConfig } from 'mssql';
import type { Env } from '../config/env.js';

export function toMssqlConfig(env: Env): MssqlConfig {
  return {
    server: env.DB_SERVER,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    options: {
      encrypt: env.DB_ENCRYPT,
      trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE,
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30_000 },
  };
}
