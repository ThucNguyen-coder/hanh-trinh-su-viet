import {
  createParamDecorator,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role, SessionUser } from '@su-viet/shared';
import type { Request } from 'express';
import { AppError } from '../common/app-error.js';
import type { Env } from '../config/env.js';
import { ENV } from '../config/env.token.js';
import { DatabaseService } from '../database/database.service.js';

export const SESSION_COOKIE = 'svh_session';

export interface SessionClaims {
  /** user id */
  sub: number;
  /** session id: lets logout cancel the token before it expires */
  sid: string;
}

export interface AuthedRequest extends Request {
  user: SessionUser;
  sessionId: string;
}

const PUBLIC = 'route:public';
const ROLES = 'route:roles';

/** Reachable without logging in. Every other route needs a session (US-36). */
export const Public = () => SetMetadata(PUBLIC, true);
/** Restricts a route or controller to some roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

/** BR-06: the user always comes from the session, never from request data. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthedRequest>().user,
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly db: DatabaseService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    this.checkOrigin(request);

    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const claims = await this.readClaims(request);
    // BR-07: lock state and role come from the database on every request.
    const [user] = claims
      ? await this.db.call<{ UserId: number; DisplayName: string; Email: string; Role: Role }>(
          'usp_Auth_GetSessionUser',
          { SessionId: claims.sid, UserId: claims.sub },
        )
      : [];
    if (!claims || !user) throw new AppError(401, 'UNAUTHENTICATED');

    request.sessionId = claims.sid;
    request.user = {
      userId: user.UserId,
      displayName: user.DisplayName,
      email: user.Email,
      role: user.Role,
    };
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (roles && !roles.includes(user.Role)) throw new AppError(403, 'FORBIDDEN');
    return true;
  }

  private async readClaims(request: Request): Promise<SessionClaims | undefined> {
    const token: unknown = request.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string') return undefined;
    return this.jwt.verifyAsync<SessionClaims>(token).catch(() => undefined);
  }

  /** Cookies are sent automatically, so refuse changes requested by other sites (CSRF). */
  private checkOrigin(request: Request): void {
    const origin = request.headers.origin;
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method) || !origin) return;
    if (!this.env.CORS_ORIGINS.includes(origin)) throw new AppError(403, 'BAD_ORIGIN');
  }
}
