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
    return {
      emailSent: await this.mail.send(this.verifyMail(input.email, input.displayName, token.raw)),
    };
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
    // Not awaited: a slower answer would tell that the email exists.
    if (user) this.mail.sendLater(this.verifyMail(email, user.DisplayName, token.raw));
  }

  /** Silent when the email is unknown (US-04 AC3). */
  async forgotPassword(email: string): Promise<void> {
    const token = this.newToken(GAME_CONFIG.resetTokenMinutes * 60_000);
    const [user] = await this.db.call<{ DisplayName: string }>('usp_Auth_CreateResetToken', {
      Email: email,
      TokenHash: token.hash,
      TokenExpiresAt: token.expiresAt,
    });
    if (!user) return;
    this.mail.sendLater({
      to: email,
      subject: 'Đặt lại mật khẩu Sử Việt Hành',
      text:
        `Chào ${user.DisplayName},\n\nBấm liên kết dưới đây để đặt mật khẩu mới:\n` +
        `${this.env.WEB_URL}/dat-lai-mat-khau?token=${token.raw}\n\n` +
        `Liên kết có hạn ${GAME_CONFIG.resetTokenMinutes} phút và chỉ dùng được một lần. ` +
        'Nếu bạn không yêu cầu, hãy bỏ qua email này, mật khẩu cũ vẫn dùng được.',
    });
  }

  async checkResetToken(token: string): Promise<void> {
    await this.db.call('usp_Auth_CheckResetToken', { TokenHash: sha256(token) });
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const { Email } = await this.db.callOne<{ Email: string }>('usp_Auth_ResetPassword', {
      TokenHash: sha256(token),
      PasswordHash: await this.hashPassword(password),
    });
    // Someone locked out by wrong guesses can log in at once with the new password.
    await this.db.call('usp_Auth_ClearFailedLogins', { EmailHash: sha256(Email) });
  }

  async updateProfile(userId: number, displayName: string): Promise<void> {
    await this.db.call('usp_Auth_UpdateProfile', { UserId: userId, DisplayName: displayName });
  }

  async changePassword(userId: number, sessionId: string, current: string, next: string) {
    await this.requirePassword(userId, current, 'currentPassword');
    await this.db.call('usp_Auth_ChangePassword', {
      UserId: userId,
      PasswordHash: await this.hashPassword(next),
      KeepSessionId: sessionId,
    });
  }

  async deleteAccount(user: SessionUser, password: string): Promise<void> {
    await this.requirePassword(user.userId, password, 'password');
    await this.db.call('usp_Auth_DeleteAccount', {
      UserId: user.userId,
      EmailHash: sha256(user.email),
    });
  }

  private async requirePassword(userId: number, password: string, field: string) {
    const row = await this.db.callOne<{ PasswordHash: string }>('usp_Auth_GetPasswordHash', {
      UserId: userId,
    });
    if (await bcrypt.compare(password, row.PasswordHash)) return;
    const error = new AppError(400, 'WRONG_PASSWORD');
    throw new AppError(400, 'WRONG_PASSWORD', { fields: { [field]: error.message } });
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

  private verifyMail(email: string, name: string, token: string) {
    return {
      to: email,
      subject: 'Xác thực email cho tài khoản Sử Việt Hành',
      text:
        `Chào ${name},\n\nBấm liên kết dưới đây để xác thực email:\n` +
        `${this.env.WEB_URL}/xac-thuc?token=${token}\n\n` +
        `Liên kết có hạn ${GAME_CONFIG.verifyTokenHours} giờ và chỉ dùng được một lần. ` +
        'Nếu bạn không đăng ký, hãy bỏ qua email này.',
    };
  }
}
