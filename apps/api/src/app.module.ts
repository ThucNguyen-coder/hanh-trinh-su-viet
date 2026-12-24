import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AssetsController, UploadsController } from './admin/assets.controller.js';
import { ContentController } from './admin/content.controller.js';
import { ContentService } from './admin/content.service.js';
import { SupportController } from './admin/support.controller.js';
import { UsersController } from './admin/users.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { AuthGuard } from './auth/session.js';
import { ErrorFilter } from './common/error.filter.js';
import { ErrorLogService } from './common/error-log.service.js';
import type { Env } from './config/env.js';
import { ENV } from './config/env.token.js';
import { DatabaseService } from './database/database.service.js';
import { FeedbackController } from './feedback/feedback.controller.js';
import { HealthController } from './health/health.controller.js';
import { MailService } from './mail/mail.service.js';
import { PlayController } from './play/play.controller.js';
import { PlayService } from './play/play.service.js';

@Module({})
export class AppModule {
  /** The validated env is passed in so main.ts and tests control configuration. */
  static register(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        JwtModule.register({
          secret: env.JWT_SECRET,
          signOptions: { algorithm: 'HS256' },
          verifyOptions: { algorithms: ['HS256'] },
        }),
      ],
      controllers: [
        HealthController,
        AuthController,
        PlayController,
        ContentController,
        UsersController,
        AssetsController,
        UploadsController,
        SupportController,
        FeedbackController,
      ],
      providers: [
        { provide: ENV, useValue: env },
        DatabaseService,
        ErrorLogService,
        MailService,
        AuthService,
        PlayService,
        ContentService,
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}
