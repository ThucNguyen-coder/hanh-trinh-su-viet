import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { loadEnv } from './config/env.js';

async function bootstrap(): Promise<void> {
  // Local development reads apps/api/.env; on the server, real env vars are used.
  const envFile = process.env.ENV_FILE ?? '.env';
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const env = loadEnv();
  const app = await NestFactory.create(AppModule.register(env));
  app.enableShutdownHooks();
  configureApp(app, env);
  await app.listen(env.PORT);
  Logger.log(`API listening on http://localhost:${env.PORT} (docs at /docs)`, 'Bootstrap');
}

void bootstrap();
