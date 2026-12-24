import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const db = { DB_NAME: 'su_viet', DB_USER: 'app', DB_PASSWORD: 'secret' };

describe('loadEnv', () => {
  it('applies defaults when optional variables are missing', () => {
    const env = loadEnv(db);
    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      CORS_ORIGINS: ['http://localhost:3000'],
      DB_SERVER: 'localhost',
      DB_PORT: 1433,
      DB_NAME: 'su_viet',
      DB_USER: 'app',
      DB_PASSWORD: 'secret',
      DB_ENCRYPT: false,
      DB_TRUST_SERVER_CERTIFICATE: true,
    });
  });

  it('parses numbers, booleans and splits CORS_ORIGINS', () => {
    const env = loadEnv({
      ...db,
      PORT: '8080',
      DB_PORT: '1500',
      DB_ENCRYPT: 'true',
      DB_TRUST_SERVER_CERTIFICATE: 'false',
      CORS_ORIGINS: 'http://a.test, http://b.test,',
    });
    expect(env.PORT).toBe(8080);
    expect(env.DB_PORT).toBe(1500);
    expect(env.DB_ENCRYPT).toBe(true);
    expect(env.DB_TRUST_SERVER_CERTIFICATE).toBe(false);
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('requires database credentials', () => {
    expect(() => loadEnv({})).toThrow(/DB_NAME.*DB_USER.*DB_PASSWORD/);
  });

  it('rejects a database name that is not a plain identifier', () => {
    expect(() => loadEnv({ ...db, DB_NAME: 'x]; DROP DATABASE y' })).toThrow(/DB_NAME/);
  });

  it('fails fast on an invalid PORT', () => {
    expect(() => loadEnv({ ...db, PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rejects a boolean that is not true/false', () => {
    expect(() => loadEnv({ ...db, DB_ENCRYPT: 'yes' })).toThrow(/DB_ENCRYPT/);
  });

  it('fails fast on an unknown NODE_ENV', () => {
    expect(() => loadEnv({ ...db, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});
