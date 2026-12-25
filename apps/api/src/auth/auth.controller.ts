import { Controller, Delete, Get, HttpCode, Inject, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  accountDeleteSchema,
  emailOnlySchema,
  loginSchema,
  passwordChangeSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
  type SessionUser,
} from '@su-viet/shared';
import type { CookieOptions, Response } from 'express';
import type { z } from 'zod';
import { ApiZodBody, ZodBody } from '../common/zod.js';
import type { Env } from '../config/env.js';
import { ENV } from '../config/env.token.js';
import { AuthService } from './auth.service.js';
import { CurrentUser, Public, SESSION_COOKIE, type AuthedRequest } from './session.js';

@ApiTags('auth')
@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Public()
  @Post('auth/register')
  @ApiZodBody(registerSchema)
  register(@ZodBody(registerSchema) body: z.output<typeof registerSchema>) {
    return this.auth.register(body);
  }

  @Public()
  @Post('auth/verify-email')
  @HttpCode(204)
  @ApiZodBody(tokenSchema)
  async verifyEmail(@ZodBody(tokenSchema) body: { token: string }): Promise<void> {
    await this.auth.verifyEmail(body.token);
  }

  @Public()
  @Post('auth/resend-verification')
  @HttpCode(204)
  @ApiZodBody(emailOnlySchema)
  async resend(@ZodBody(emailOnlySchema) body: { email: string }): Promise<void> {
    await this.auth.resendVerification(body.email);
  }

  @Public()
  @Post('auth/forgot-password')
  @HttpCode(204)
  @ApiZodBody(emailOnlySchema)
  forgotPassword(@ZodBody(emailOnlySchema) body: { email: string }): Promise<void> {
    return this.auth.forgotPassword(body.email);
  }

  @Public()
  @Post('auth/check-reset-token')
  @HttpCode(204)
  @ApiZodBody(tokenSchema)
  checkResetToken(@ZodBody(tokenSchema) body: { token: string }): Promise<void> {
    return this.auth.checkResetToken(body.token);
  }

  @Public()
  @Post('auth/reset-password')
  @HttpCode(204)
  @ApiZodBody(resetPasswordSchema)
  resetPassword(
    @ZodBody(resetPasswordSchema) body: z.output<typeof resetPasswordSchema>,
  ): Promise<void> {
    return this.auth.resetPassword(body.token, body.password);
  }

  @Public()
  @Post('auth/login')
  @HttpCode(200)
  @ApiZodBody(loginSchema)
  async login(
    @ZodBody(loginSchema) body: z.output<typeof loginSchema>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionUser> {
    const { user, cookie, expiresAt } = await this.auth.login(body.email, body.password);
    response.cookie(SESSION_COOKIE, cookie, { ...this.cookieOptions(), expires: expiresAt });
    return user;
  }

  @Post('auth/logout')
  @HttpCode(204)
  async logout(
    @Req() request: AuthedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(request.sessionId);
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  @Get('me')
  me(@CurrentUser() user: SessionUser): SessionUser {
    return user;
  }

  @Patch('me')
  @ApiZodBody(profileSchema)
  async updateProfile(
    @CurrentUser() user: SessionUser,
    @ZodBody(profileSchema) body: z.output<typeof profileSchema>,
  ): Promise<SessionUser> {
    await this.auth.updateProfile(user.userId, body.displayName);
    return { ...user, displayName: body.displayName };
  }

  @Post('me/password')
  @HttpCode(204)
  @ApiZodBody(passwordChangeSchema)
  changePassword(
    @Req() request: AuthedRequest,
    @ZodBody(passwordChangeSchema) body: z.output<typeof passwordChangeSchema>,
  ): Promise<void> {
    const { user, sessionId } = request;
    return this.auth.changePassword(user.userId, sessionId, body.currentPassword, body.password);
  }

  @Delete('me')
  @HttpCode(204)
  @ApiZodBody(accountDeleteSchema)
  async deleteAccount(
    @CurrentUser() user: SessionUser,
    @ZodBody(accountDeleteSchema) body: { password: string },
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.deleteAccount(user, body.password);
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  private cookieOptions(): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.env.COOKIE_SECURE, path: '/' };
  }
}
