import {
  Catch,
  HttpException,
  Injectable,
  ServiceUnavailableException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { ApiErrorBody } from '@su-viet/shared';
import type { Request, Response } from 'express';
import { AppError } from './app-error.js';
import { ErrorLogService } from './error-log.service.js';
import { ERROR_MESSAGES } from './messages.js';

/** Turns every failure into ApiErrorBody and hides the details of unexpected ones. */
@Catch()
@Injectable()
export class ErrorFilter implements ExceptionFilter {
  constructor(private readonly errorLog: ErrorLogService) {}

  catch(error: unknown, host: ArgumentsHost): void {
    const request = host.switchToHttp().getRequest<Request>();
    const response = host.switchToHttp().getResponse<Response>();

    if (error instanceof AppError) {
      const body: ApiErrorBody = { code: error.code, message: error.message, ...error.extra };
      response.status(error.status).json(body);
      return;
    }
    if (error instanceof HttpException && error.getStatus() < 500) {
      const status = error.getStatus();
      const code = status === 404 ? 'NOT_FOUND' : status === 413 ? 'FILE_TOO_LARGE' : 'VALIDATION';
      response.status(status).json({ code, message: ERROR_MESSAGES[code] });
      return;
    }
    // The health check answers 503 with its own body and has already logged the cause.
    if (error instanceof ServiceUnavailableException) {
      response.status(503).json(error.getResponse());
      return;
    }
    const isError = error instanceof Error;
    void this.errorLog.write('api', isError ? error.message : String(error), {
      method: request.method,
      path: request.path,
      stack: isError ? error.stack : undefined,
    });
    response.status(500).json({ code: 'INTERNAL', message: ERROR_MESSAGES.INTERNAL });
  }
}
