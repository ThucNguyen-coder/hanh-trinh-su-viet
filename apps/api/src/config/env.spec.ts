import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const required = {
  DB_NAME: 'su_viet',
  DB_USER: 'app',
  DB_PASSWORD: 'secret',
  JWT_SECRET: 'x'.repeat(32),
};

describe('loadEnv', () => {
  it('applies defaults when optional variables are missing', () => {
    expect(loadEnv(required)).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      CORS_ORIGINS: ['http://localhost:3000'],
      DB_SERVER: 'localhost',
      DB_PORT: 1433,
      DB_ENCRYPT: false,
      DB_TRUST_SERVER_CERTIFICATE: true,
      MAIL_OUTBOX_DIR: '.outbox',
    });
  });

  it('parses numbers, booleans and splits CORS_ORIGINS', () => {
    const env = loadEnv({
      ...required,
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

  it('requires database credentials and a session secret', () => {
    expect(() => loadEnv({})).toThrow(/DB_NAME.*DB_USER.*DB_PASSWORD.*JWT_SECRET/);
  });

  it.each([
    ['DB_NAME', 'x]; DROP DATABASE y'],
    ['PORT', 'abc'],
    ['DB_ENCRYPT', 'yes'],
    ['NODE_ENV', 'staging'],
    ['JWT_SECRET', 'too-short'],
  ])('fails fast on an invalid %s', (name, value) => {
    expect(() => loadEnv({ ...required, [name]: value })).toThrow(new RegExp(name));
  });

  it('refuses to start in production without a mail server', () => {
    expect(() => loadEnv({ ...required, NODE_ENV: 'production' })).toThrow(/MAIL_HOST/);
  });
});
