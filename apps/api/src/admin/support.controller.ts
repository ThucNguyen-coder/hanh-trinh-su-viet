import {
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  FEEDBACK_STATUSES,
  FEEDBACK_TYPES,
  feedbackStatusSchema,
  type AdminFeedback,
  type ChapterStats,
  type FeedbackStatus,
} from '@su-viet/shared';
import { Roles } from '../auth/session.js';
import { ErrorLogService } from '../common/error-log.service.js';
import { ApiZodBody, ZodBody } from '../common/zod.js';
import { DatabaseService } from '../database/database.service.js';

const PAGE_SIZE = 20;
/** An unknown filter value means "no filter". */
const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  values.find((v) => v === value) ?? null;

@ApiTags('admin: support')
@Controller('admin')
export class SupportController {
  constructor(
    private readonly db: DatabaseService,
    private readonly errorLog: ErrorLogService,
  ) {}

  @Get('feedbacks')
  @Roles('editor', 'admin')
  @ApiQuery({ name: 'type', required: false, enum: FEEDBACK_TYPES })
  @ApiQuery({ name: 'status', required: false, enum: FEEDBACK_STATUSES })
  @ApiQuery({ name: 'page', required: false })
  async listFeedbacks(
    @Query('type') type: unknown,
    @Query('status') status: unknown,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    const rows = await this.db.call<{
      FeedbackId: number;
      Type: AdminFeedback['type'];
      Message: string;
      ChapterId: number;
      SceneId: number | null;
      EndingId: number | null;
      PlaceLabel: string;
      Status: FeedbackStatus;
      CreatedAt: Date;
      UserName: string | null;
      PlaceExists: boolean;
      Total: number;
    }>('usp_Feedback_List', {
      Type: oneOf(FEEDBACK_TYPES, type),
      Status: oneOf(FEEDBACK_STATUSES, status),
      Offset: (Math.max(page, 1) - 1) * PAGE_SIZE,
      Limit: PAGE_SIZE,
    });
    const feedbacks = rows.map((r): AdminFeedback => ({
      feedbackId: r.FeedbackId,
      type: r.Type,
      message: r.Message,
      status: r.Status,
      chapterId: r.ChapterId,
      sceneId: r.SceneId,
      endingId: r.EndingId,
      placeLabel: r.PlaceLabel,
      placeExists: r.PlaceExists,
      userName: r.UserName,
      createdAt: r.CreatedAt.toISOString(),
    }));
    return { feedbacks, total: rows[0]?.Total ?? 0, pageSize: PAGE_SIZE };
  }

  @Patch('feedbacks/:id')
  @Roles('editor', 'admin')
  @HttpCode(204)
  @ApiZodBody(feedbackStatusSchema)
  async setFeedbackStatus(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(feedbackStatusSchema) body: { status: FeedbackStatus },
  ): Promise<void> {
    await this.db.call('usp_Feedback_SetStatus', { FeedbackId: id, Status: body.status });
  }

  @Get('stats')
  @Roles('admin')
  async stats(): Promise<ChapterStats[]> {
    const [chapters, points] = (await this.db.callMany('usp_Admin_GetStats')) as [
      { ChapterId: number; Title: string; Players: number; Completed: number }[],
      {
        ChapterId: number;
        ChoicePointId: number;
        SceneTitle: string;
        Question: string;
        Answers: number;
        Wrong: number;
      }[],
    ];
    return chapters.map((c) => ({
      chapterId: c.ChapterId,
      title: c.Title,
      players: c.Players,
      completed: c.Completed,
      choicePoints: points
        .filter((p) => p.ChapterId === c.ChapterId)
        .map((p) => ({
          choicePointId: p.ChoicePointId,
          sceneTitle: p.SceneTitle,
          question: p.Question,
          answers: p.Answers,
          wrong: p.Wrong,
        })),
    }));
  }

  @Get('logs')
  @Roles('admin')
  logs() {
    return this.errorLog.recent(200);
  }
}
