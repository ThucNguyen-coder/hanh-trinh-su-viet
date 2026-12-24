import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { GAME_CONFIG } from '@su-viet/shared';
import cookieParser from 'cookie-parser';
import { raw, type NextFunction, type Request, type Response } from 'express';
import type { Env } from './config/env.js';

export const API_PREFIX = 'api/v1';

/**
 * Shared by main.ts and the tests so tests exercise the same prefix, cookies,
 * CORS and docs configuration as the real server.
 */
export function configureApp(app: INestApplication, env: Env): void {
  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true });
  app.use(cookieParser());
  app.use(
    `/${API_PREFIX}/admin/assets`,
    raw({ type: 'application/octet-stream', limit: GAME_CONFIG.maxAssetBytes }),
  );
  // Personal data must not stay in the browser cache after logging out (US-06).
  app.use((_: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Sử Việt Hành API')
    .setVersion('0.1.0')
    .addCookieAuth('svh_session')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));
}
