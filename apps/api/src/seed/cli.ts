import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { emailSchema, passwordSchema, type Role } from '@su-viet/shared';
import { ContentService } from '../admin/content.service.js';
import { AppModule } from '../app.module.js';
import { AuthService } from '../auth/auth.service.js';
import { AppError } from '../common/app-error.js';
import { loadEnv } from '../config/env.js';
import { DatabaseService } from '../database/database.service.js';
import { SEED_DIR } from '../database/migrations/paths.js';
import { readSeed, seedChapter } from './seed.js';

const SAMPLE_ACCOUNTS: { role: Role; email: string; displayName: string }[] = [
  { role: 'player', email: 'nguoichoi@suviet.test', displayName: 'Người chơi mẫu' },
  { role: 'editor', email: 'bientap@suviet.test', displayName: 'Biên tập viên mẫu' },
  { role: 'admin', email: 'quantri@suviet.test', displayName: 'Quản trị viên mẫu' },
];

/**
 * `npm run db:seed`: accounts, then the Bạch Đằng chapter.
 * Local: three sample accounts sharing SEED_PASSWORD.
 * Production: only the first admin, from SEED_ADMIN_EMAIL and SEED_PASSWORD.
 * `npm run db:seed -- --replace` hides the chapter of an earlier seed and loads the new one.
 */
async function main(): Promise<void> {
  const envFile = process.env.ENV_FILE ?? '.env';
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const env = loadEnv();
  const password = passwordSchema.safeParse(process.env.SEED_PASSWORD);
  if (!password.success) throw new Error('Set SEED_PASSWORD (at least 8 characters) in .env');
  const accounts =
    env.NODE_ENV === 'production'
      ? [
          {
            role: 'admin' as const,
            email: emailSchema.parse(process.env.SEED_ADMIN_EMAIL),
            displayName: 'Quản trị viên',
          },
        ]
      : SAMPLE_ACCOUNTS;

  const app = await NestFactory.createApplicationContext(AppModule.register(env), {
    logger: ['error', 'warn'],
  });
  try {
    const hash = await app.get(AuthService).hashPassword(password.data);
    let adminId: number | null = null;
    for (const account of accounts) {
      const row = await app.get(DatabaseService).callOne<{ UserId: number }>('usp_Admin_SeedUser', {
        DisplayName: account.displayName,
        Email: account.email,
        PasswordHash: hash,
        Role: account.role,
      });
      if (account.role === 'admin') adminId = row.UserId;
      console.log(`Account ready: ${account.email} (${account.role})`);
    }
    const publicDir = process.env.WEB_PUBLIC_DIR ?? resolve(SEED_DIR, '../../../web/public');
    const seed = readSeed(resolve(SEED_DIR, 'bach-dang-938.json'));
    const result = await seedChapter(app.get(ContentService), seed, {
      publicDir,
      publishAs: adminId,
      replace: process.argv.includes('--replace'),
    });
    console.log(
      result.created
        ? `Chapter ${result.chapterId} created and published.`
        : `Chapter ${result.chapterId} already exists; left unchanged (use --replace for the new version).`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  if (error instanceof AppError && error.extra.details) console.error(error.extra.details);
  process.exitCode = 1;
});
