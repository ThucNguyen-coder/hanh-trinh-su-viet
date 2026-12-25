import { Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { clientErrorSchema, feedbackSchema, type SessionUser } from '@su-viet/shared';
import type { z } from 'zod';
import { CurrentUser, Public } from '../auth/session.js';
import { ErrorLogService } from '../common/error-log.service.js';
import { ApiZodBody, ZodBody } from '../common/zod.js';
import { DatabaseService } from '../database/database.service.js';

/** Browser errors accepted per minute, so nobody can fill the disk with them. */
const MAX_CLIENT_ERRORS = 60;

@ApiTags('feedback')
@Controller()
export class FeedbackController {
  private minute = 0;
  private count = 0;

  constructor(
    private readonly db: DatabaseService,
    private readonly errorLog: ErrorLogService,
  ) {}

  @Post('feedbacks')
  @HttpCode(204)
  @ApiZodBody(feedbackSchema)
  async create(
    @CurrentUser() user: SessionUser,
    @ZodBody(feedbackSchema) body: z.output<typeof feedbackSchema>,
  ): Promise<void> {
    await this.db.call('usp_Feedback_Create', {
      UserId: user.userId,
      Type: body.type,
      Message: body.message,
      SceneId: body.sceneId ?? null,
      EndingId: body.endingId ?? null,
    });
  }

  /** Public, because pages can also break for guests (US-41). */
  @Public()
  @Post('client-errors')
  @HttpCode(204)
  @ApiZodBody(clientErrorSchema)
  async clientError(@ZodBody(clientErrorSchema) body: z.output<typeof clientErrorSchema>) {
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== this.minute) [this.minute, this.count] = [minute, 0];
    this.count += 1;
    if (this.count <= MAX_CLIENT_ERRORS) {
      await this.errorLog.write('web', body.message, { path: body.path });
    }
  }
}
