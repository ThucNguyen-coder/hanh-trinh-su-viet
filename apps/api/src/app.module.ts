import { type DynamicModule, Module } from '@nestjs/common';
import type { Env } from './config/env.js';
import { ENV } from './config/env.token.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';

@Module({})
export class AppModule {
  /** The validated env is passed in so main.ts and tests control configuration. */
  static register(env: Env): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [DatabaseModule],
      controllers: [HealthController],
      providers: [{ provide: ENV, useValue: env }],
      exports: [ENV],
    };
  }
}
