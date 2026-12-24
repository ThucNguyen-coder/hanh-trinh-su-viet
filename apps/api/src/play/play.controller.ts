import { Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { answerSchema, retrySchema, trialAnswerSchema, type SessionUser } from '@su-viet/shared';
import type { z } from 'zod';
import { CurrentUser, Public } from '../auth/session.js';
import { ApiZodBody, ZodBody } from '../common/zod.js';
import { PlayService } from './play.service.js';

/** Any signed-in user may play: editors and admins are players too. */
@ApiTags('play')
@Controller()
export class PlayController {
  constructor(private readonly play: PlayService) {}

  @Public()
  @Get('chapters')
  listChapters() {
    return this.play.listChapters();
  }

  @Public()
  @Get('sources')
  listSources() {
    return this.play.listSources();
  }

  @Public()
  @Get('trial')
  getTrial() {
    return this.play.getTrial();
  }

  /** Graded like a real answer, but nothing is saved (US-05). */
  @Public()
  @Post('trial/answer')
  @HttpCode(200)
  @ApiZodBody(trialAnswerSchema)
  answerTrial(@ZodBody(trialAnswerSchema) body: { optionId: number }) {
    return this.play.answerTrial(body.optionId);
  }

  @Get('me/endings')
  listEndings(@CurrentUser() user: SessionUser) {
    return this.play.listEndings(user.userId);
  }

  @Get('me/endings/:id')
  getEnding(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.play.getEnding(user.userId, id);
  }

  @Get('me/progress')
  listProgress(@CurrentUser() user: SessionUser) {
    return this.play.listProgress(user.userId);
  }

  @Get('chapters/:id')
  getChapter(@Param('id', ParseIntPipe) id: number) {
    return this.play.getChapter(id);
  }

  @Post('chapters/:id/start')
  @HttpCode(200)
  start(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.play.start(user.userId, id);
  }

  @Post('chapters/:id/continue')
  @HttpCode(200)
  continue(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.play.continue(user.userId, id);
  }

  @Post('chapters/:id/restart')
  @HttpCode(200)
  restart(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.play.restart(user.userId, id);
  }

  @Get('chapters/:id/summary')
  summary(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.play.summary(user.userId, id);
  }

  @Get('scenes/:id')
  getScene(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.play.getScene(user.userId, id);
  }

  @Post('choice-points/:id/reach')
  @HttpCode(204)
  reach(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.play.reach(user.userId, id);
  }

  @Post('choice-points/:id/answer')
  @HttpCode(200)
  @ApiZodBody(answerSchema)
  answer(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(answerSchema) body: z.output<typeof answerSchema>,
  ) {
    return this.play.answer(user.userId, id, body.optionId, body.requestKey);
  }

  @Post('choice-points/:id/retry')
  @HttpCode(204)
  @ApiZodBody(retrySchema)
  retry(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(retrySchema) body: z.output<typeof retrySchema>,
  ) {
    return this.play.retry(user.userId, id, body.requestKey);
  }
}
