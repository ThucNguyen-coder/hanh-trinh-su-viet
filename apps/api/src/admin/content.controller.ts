import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  chapterCreateSchema,
  chapterUpdateSchema,
  choicePointSchema,
  dialoguesSchema,
  endingSchema,
  orderSchema,
  rejectSchema,
  sceneSchema,
  sourceSchema,
  startSceneSchema,
  visibilitySchema,
  type SessionUser,
} from '@su-viet/shared';
import type { z } from 'zod';
import { CurrentUser, Roles } from '../auth/session.js';
import { ApiZodBody, ZodBody } from '../common/zod.js';
import { ContentService } from './content.service.js';

@ApiTags('admin: content')
@Roles('editor', 'admin')
@Controller('admin')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @Get('chapters')
  listChapters() {
    return this.content.listChapters();
  }

  @Get('chapters/:id')
  getChapter(@Param('id', ParseIntPipe) id: number) {
    return this.content.getChapter(id);
  }

  @Post('chapters')
  @ApiZodBody(chapterCreateSchema)
  createChapter(@ZodBody(chapterCreateSchema) body: z.output<typeof chapterCreateSchema>) {
    return this.content.createChapter(body);
  }

  @Put('chapters/order')
  @HttpCode(204)
  @ApiZodBody(orderSchema)
  setChapterOrder(@ZodBody(orderSchema) body: { ids: number[] }) {
    return this.content.setChapterOrder(body.ids);
  }

  @Put('chapters/:id')
  @HttpCode(204)
  @ApiZodBody(chapterUpdateSchema)
  updateChapter(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(chapterUpdateSchema) body: z.output<typeof chapterUpdateSchema>,
  ) {
    return this.content.updateChapter(id, body);
  }

  @Put('chapters/:id/visibility')
  @HttpCode(204)
  @ApiZodBody(visibilitySchema)
  setVisibility(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(visibilitySchema) body: z.output<typeof visibilitySchema>,
  ) {
    return this.content.setVisibility(id, body.visibility);
  }

  @Put('chapters/:id/start-scene')
  @HttpCode(204)
  @ApiZodBody(startSceneSchema)
  setStartScene(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(startSceneSchema) body: { sceneId: number },
  ) {
    return this.content.setStartScene(id, body.sceneId);
  }

  @Put('chapters/:id/scenes/order')
  @HttpCode(204)
  @ApiZodBody(orderSchema)
  setSceneOrder(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(orderSchema) body: { ids: number[] },
  ) {
    return this.content.setSceneOrder(id, body.ids);
  }

  @Post('chapters/:id/scenes')
  @ApiZodBody(sceneSchema)
  createScene(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(sceneSchema) body: z.output<typeof sceneSchema>,
  ) {
    return this.content.saveScene({ chapterId: id }, body);
  }

  @Put('scenes/:id')
  @ApiZodBody(sceneSchema)
  updateScene(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(sceneSchema) body: z.output<typeof sceneSchema>,
  ) {
    return this.content.saveScene({ sceneId: id }, body);
  }

  @Delete('scenes/:id')
  @HttpCode(204)
  deleteScene(@Param('id', ParseIntPipe) id: number) {
    return this.content.deleteScene(id);
  }

  @Put('scenes/:id/dialogues')
  @HttpCode(204)
  @ApiZodBody(dialoguesSchema)
  saveDialogues(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(dialoguesSchema) body: z.output<typeof dialoguesSchema>,
  ) {
    return this.content.saveDialogues(id, body);
  }

  @Put('scenes/:id/choice-point')
  @ApiZodBody(choicePointSchema)
  saveChoicePoint(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(choicePointSchema) body: z.output<typeof choicePointSchema>,
  ) {
    return this.content.saveChoicePoint(id, body);
  }

  @Post('chapters/:id/endings')
  @ApiZodBody(endingSchema)
  createEnding(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(endingSchema) body: z.output<typeof endingSchema>,
  ) {
    return this.content.saveEnding({ chapterId: id }, body);
  }

  @Put('endings/:id')
  @ApiZodBody(endingSchema)
  updateEnding(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(endingSchema) body: z.output<typeof endingSchema>,
  ) {
    return this.content.saveEnding({ endingId: id }, body);
  }

  @Delete('chapters/:id')
  @HttpCode(204)
  deleteChapter(@Param('id', ParseIntPipe) id: number) {
    return this.content.deleteChapter(id);
  }

  @Delete('scenes/:id/choice-point')
  @HttpCode(204)
  deleteChoicePoint(@Param('id', ParseIntPipe) id: number) {
    return this.content.deleteChoicePoint(id);
  }

  @Delete('endings/:id')
  @HttpCode(204)
  deleteEnding(@Param('id', ParseIntPipe) id: number) {
    return this.content.deleteEnding(id);
  }

  @Get('sources')
  listSources() {
    return this.content.listSources();
  }

  @Post('sources')
  @ApiZodBody(sourceSchema)
  createSource(@ZodBody(sourceSchema) body: z.output<typeof sourceSchema>) {
    return this.content.saveSource(null, body);
  }

  @Put('sources/:id')
  @ApiZodBody(sourceSchema)
  updateSource(
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(sourceSchema) body: z.output<typeof sourceSchema>,
  ) {
    return this.content.saveSource(id, body);
  }

  @Delete('sources/:id')
  @HttpCode(204)
  deleteSource(@Param('id', ParseIntPipe) id: number) {
    return this.content.deleteSource(id);
  }

  @Get('needs-check')
  @ApiQuery({ name: 'chapterId', required: false })
  listNeedsCheck(@Query('chapterId', new ParseIntPipe({ optional: true })) chapterId?: number) {
    return this.content.listNeedsCheck(chapterId ?? null);
  }

  @Get('chapters/:id/check')
  checkChapter(@Param('id', ParseIntPipe) id: number) {
    return this.content.checkChapter(id);
  }

  /** Since the review flow exists, editors submit and only admins publish (US-29). */
  @Post('chapters/:id/submit')
  @HttpCode(204)
  submit(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.submit(id, user.userId);
  }

  @Post('chapters/:id/reject')
  @Roles('admin')
  @HttpCode(204)
  @ApiZodBody(rejectSchema)
  reject(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(rejectSchema) body: { reason: string },
  ) {
    return this.content.reject(id, user.userId, body.reason);
  }

  @Post('chapters/:id/publish')
  @Roles('admin')
  @HttpCode(204)
  publish(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.publish(id, user.userId);
  }

  @Post('chapters/:id/unpublish')
  @Roles('admin')
  @HttpCode(204)
  unpublish(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.unpublish(id, user.userId);
  }
}
