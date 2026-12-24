import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

/**
 * Environment variables are validated once at startup so a missing or
 * malformed value fails fast instead of surfacing later as a runtime bug.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  /** Comma-separated list of origins allowed by CORS, e.g. the Next.js web app. */
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),

  DB_SERVER: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(1433),
  DB_NAME: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'DB_NAME must be a plain identifier'),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  /** Encrypt the connection. Required on shared servers; optional on localhost. */
  DB_ENCRYPT: booleanString.default(false),
  /** Accept a self-signed certificate (local development only). */
  DB_TRUST_SERVER_CERTIFICATE: booleanString.default(true),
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
