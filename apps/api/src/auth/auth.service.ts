import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { GAME_CONFIG, type registerSchema, type Role, type SessionUser } from '@su-viet/shared';
import bcrypt from 'bcryptjs';
import type { z } from 'zod';
import { AppError } from '../common/app-error.js';
import type { Env } from '../config/env.js';
import { ENV } from '../config/env.token.js';
import { DatabaseService } from '../database/database.service.js';
import { MailService } from '../mail/mail.service.js';
import type { SessionClaims } from './session.js';

const HOUR = 3_600_000;

interface LoginRow {
  UserId: number;
  DisplayName: string;
  Email: string;
  PasswordHash: string;
  Role: Role;
  IsEmailVerified: boolean;
  IsLocked: boolean;
}

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  /** Compared against when the email is unknown, so both cases take equally long. */
  private readonly dummyHash: Promise<string>;

  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.dummyHash = bcrypt.hash(randomUUID(), env.BCRYPT_ROUNDS);
  }

  hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, this.env.BCRYPT_ROUNDS);
  }

  async register(input: z.output<typeof registerSchema>): Promise<{ emailSent: boolean }> {
    const token = this.newToken(GAME_CONFIG.verifyTokenHours * HOUR);
    try {
      await this.db.callOne('usp_Auth_Register', {
        DisplayName: input.displayName,
        Email: input.email,
        PasswordHash: await this.hashPassword(input.password),
        ConsentAt: new Date(),
        TokenHash: token.hash,
        TokenExpiresAt: token.expiresAt,
      });
    } catch (error) {
      if (error instanceof AppError && error.code === 'EMAIL_TAKEN') {
        throw new AppError(409, error.code, { fields: { email: error.message } });
      }
      throw error;
    }
    return { emailSent: await this.sendVerifyMail(input.email, input.displayName, token.raw) };
  }

  async verifyEmail(token: string): Promise<void> {
    await this.db.call('usp_Auth_VerifyEmail', { TokenHash: sha256(token) });
  }

  /** Silent when the email is unknown, so nobody can test which emails exist. */
  async resendVerification(email: string): Promise<void> {
    const token = this.newToken(GAME_CONFIG.verifyTokenHours * HOUR);
    const [user] = await this.db.call<{ DisplayName: string }>('usp_Auth_CreateVerifyToken', {
      Email: email,
      TokenHash: token.hash,
      TokenExpiresAt: token.expiresAt,
    });
    if (user) await this.sendVerifyMail(email, user.DisplayName, token.raw);
  }

  async login(
    email: string,
    password: string,
  ): Promise<{ user: SessionUser; cookie: string; expiresAt: Date }> {
    const emailHash = sha256(email);
    const [throttle, users] = (await this.db.callMany('usp_Auth_GetForLogin', {
      Email: email,
      EmailHash: emailHash,
    })) as [{ IsThrottled: boolean }[], LoginRow[]];
    if (throttle[0]?.IsThrottled) throw new AppError(429, 'TOO_MANY_ATTEMPTS');

    const user = users[0];
    const matches = await bcrypt.compare(password, user?.PasswordHash ?? (await this.dummyHash));
    if (!user || !matches) {
      await this.db.call('usp_Auth_RecordFailedLogin', {
        EmailHash: emailHash,
        MaxFailed: GAME_CONFIG.maxFailedLogins,
        LockMinutes: GAME_CONFIG.loginLockMinutes,
      });
      throw new AppError(401, 'LOGIN_FAILED');
    }
    // Only someone who knows the password learns about these two states.
    if (user.IsLocked) throw new AppError(403, 'ACCOUNT_LOCKED');
    if (!user.IsEmailVerified) throw new AppError(403, 'EMAIL_NOT_VERIFIED');

    const claims: SessionClaims = { sub: user.UserId, sid: randomUUID() };
    const expiresAt = new Date(Date.now() + GAME_CONFIG.sessionHours * HOUR);
    await this.db.call('usp_Auth_CreateSession', {
      UserId: user.UserId,
      SessionId: claims.sid,
      ExpiresAt: expiresAt,
      EmailHash: emailHash,
    });
    return {
      user: {
        userId: user.UserId,
        displayName: user.DisplayName,
        email: user.Email,
        role: user.Role,
      },
      cookie: await this.jwt.signAsync(claims, { expiresIn: GAME_CONFIG.sessionHours * 3600 }),
      expiresAt,
    };
  }

  async logout(sessionId: string): Promise<void> {
    await this.db.call('usp_Auth_RevokeSession', { SessionId: sessionId });
  }

  private newToken(lifetimeMs: number) {
    const raw = randomBytes(32).toString('hex');
    return { raw, hash: sha256(raw), expiresAt: new Date(Date.now() + lifetimeMs) };
  }

  private sendVerifyMail(email: string, name: string, token: string): Promise<boolean> {
    return this.mail.send({
      to: email,
      subject: 'Xác thực email cho tài khoản Sử Việt Hành',
      text:
        `Chào ${name},\n\nBấm liên kết dưới đây để xác thực email:\n` +
        `${this.env.WEB_URL}/xac-thuc?token=${token}\n\n` +
        `Liên kết có hạn ${GAME_CONFIG.verifyTokenHours} giờ và chỉ dùng được một lần. ` +
        'Nếu bạn không đăng ký, hãy bỏ qua email này.',
    });
  }
}
