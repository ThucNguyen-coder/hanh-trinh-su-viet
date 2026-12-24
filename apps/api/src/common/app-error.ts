import { ERROR_MESSAGES } from './messages.js';

/** An expected failure with a stable code; ErrorFilter turns it into HTTP. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly extra: { fields?: Record<string, string>; details?: unknown } = {},
  ) {
    super(ERROR_MESSAGES[code] ?? code);
  }
}
