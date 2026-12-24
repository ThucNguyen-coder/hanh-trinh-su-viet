import { Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  emailOnlySchema,
  loginSchema,
  registerSchema,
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

  private cookieOptions(): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.env.COOKIE_SECURE, path: '/' };
  }
}
