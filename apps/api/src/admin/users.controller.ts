import {
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  userUpdateSchema,
  type AdminUser,
  type ProgressStatus,
  type Role,
  type SessionUser,
  type UserProgressView,
} from '@su-viet/shared';
import type { z } from 'zod';
import { CurrentUser, Roles } from '../auth/session.js';
import { ApiZodBody, ZodBody } from '../common/zod.js';
import { DatabaseService } from '../database/database.service.js';

const PAGE_SIZE = 20;

interface UserRow {
  UserId: number;
  DisplayName: string;
  Email: string;
  Role: Role;
  IsLocked: boolean;
  IsEmailVerified: boolean;
  CreatedAt: Date;
}

const toUser = (r: UserRow): AdminUser => ({
  userId: r.UserId,
  displayName: r.DisplayName,
  email: r.Email,
  role: r.Role,
  isLocked: r.IsLocked,
  isEmailVerified: r.IsEmailVerified,
  createdAt: r.CreatedAt.toISOString(),
});

interface ProgressRow {
  ChapterId: number;
  Title: string;
  Status: ProgressStatus;
  RunNo: number;
  SceneTitle: string | null;
  AtChoicePoint: boolean;
  UpdatedAt: Date;
}
interface ChoiceRow {
  CreatedAt: Date;
  ChapterTitle: string | null;
  Question: string | null;
  OptionContent: string | null;
  IsCorrect: boolean;
}

@ApiTags('admin: users')
@Roles('admin')
@Controller('admin/users')
export class UsersController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false })
  async list(
    @Query('search', new DefaultValuePipe('')) search: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    const rows = await this.db.call<UserRow & { Total: number }>('usp_Admin_ListUsers', {
      Search: String(search).trim().slice(0, 100) || null,
      Offset: (Math.max(page, 1) - 1) * PAGE_SIZE,
      Limit: PAGE_SIZE,
    });
    return { users: rows.map(toUser), total: rows[0]?.Total ?? 0, pageSize: PAGE_SIZE };
  }

  /** Read-only: support can see where somebody is, not change it (US-54). */
  @Get(':id/progress')
  async progress(@Param('id', ParseIntPipe) id: number): Promise<UserProgressView> {
    const [users, chapters, choices] = (await this.db.callMany('usp_Admin_GetUserProgress', {
      UserId: id,
    })) as [UserRow[], ProgressRow[], ChoiceRow[]];
    return {
      user: toUser(users[0]!),
      chapters: chapters.map((r) => ({
        chapterId: r.ChapterId,
        title: r.Title,
        status: r.Status,
        runNo: r.RunNo,
        sceneTitle: r.SceneTitle,
        atChoicePoint: r.AtChoicePoint,
        updatedAt: r.UpdatedAt.toISOString(),
      })),
      recentChoices: choices.map((r) => ({
        createdAt: r.CreatedAt.toISOString(),
        chapterTitle: r.ChapterTitle,
        question: r.Question,
        option: r.OptionContent,
        isCorrect: r.IsCorrect,
      })),
    };
  }

  @Patch(':id')
  @ApiZodBody(userUpdateSchema)
  async update(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @ZodBody(userUpdateSchema) body: z.output<typeof userUpdateSchema>,
  ): Promise<AdminUser> {
    const row = await this.db.callOne<UserRow>('usp_Admin_UpdateUser', {
      ActorId: actor.userId,
      UserId: id,
      IsLocked: body.isLocked ?? null,
      Role: body.role ?? null,
    });
    return toUser(row);
  }
}
