import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');
const optionalString = z
  .string()
  .optional()
  .transform((value) => value || undefined);

/**
 * Environment variables are validated once at startup so a missing or
 * malformed value fails fast instead of surfacing later as a runtime bug.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    /** Comma-separated origins of the web app: CORS and the CSRF origin check. */
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    /** Base address of the web app, used in links inside emails. */
    WEB_URL: z.url().default('http://localhost:3000'),

    DB_SERVER: z.string().min(1).default('localhost'),
    DB_PORT: z.coerce.number().int().min(1).max(65535).default(1433),
    /** Local SQL Server without TCP: connect through this named pipe instead. */
    DB_PIPE: optionalString,
    DB_NAME: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'DB_NAME must be a plain identifier'),
    /** Runtime login: a member of su_viet_runtime (EXECUTE only) on real servers. */
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1),
    /** Schema owner used by migrations; falls back to DB_USER. */
    DB_MIGRATION_USER: optionalString,
    DB_MIGRATION_PASSWORD: optionalString,
    /** Encrypt the connection. Required on shared servers; optional on localhost. */
    DB_ENCRYPT: booleanString.default(false),
    /** Accept a self-signed certificate (local development only). */
    DB_TRUST_SERVER_CERTIFICATE: booleanString.default(true),

    /** Signs the session cookie. Generate: see README. */
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must have at least 32 characters'),
    /** Send the session cookie over HTTPS only. Turn on wherever HTTPS is available. */
    COOKIE_SECURE: booleanString.default(false),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

    /** Empty MAIL_HOST: emails are written to MAIL_OUTBOX_DIR instead of being sent. */
    MAIL_HOST: optionalString,
    MAIL_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    MAIL_USER: optionalString,
    MAIL_PASSWORD: optionalString,
    MAIL_FROM: z.string().default('Sử Việt Hành <no-reply@localhost>'),
    MAIL_OUTBOX_DIR: z.string().default('.outbox'),

    /** 3D files uploaded by editors; keep this folder in backups (US-52). */
    UPLOAD_DIR: z.string().default('uploads'),
    LOG_DIR: z.string().default('logs'),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.MAIL_HOST, {
    path: ['MAIL_HOST'],
    message: 'is required in production: players must verify their email',
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment variables: ${details}`);
  }
  return result.data;
}
