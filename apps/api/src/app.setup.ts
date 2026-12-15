import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Env } from './config/env.js';

export const API_PREFIX = 'api/v1';

/**
 * Shared by main.ts and the e2e tests so tests exercise the same
 * prefix, CORS and docs configuration as the real server.
 */
export function configureApp(app: INestApplication, env: Env): void {
  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Hành Trình Sử Việt API')
    .setVersion('0.1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));
}
