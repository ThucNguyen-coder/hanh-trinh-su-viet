import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ErrorLogEntry } from '@su-viet/shared';
import type { Env } from '../config/env.js';
import { ENV } from '../config/env.token.js';

/**
 * Errors go to the console and to logs/errors-YYYY-MM-DD.log, one JSON per line
 * (US-41). Request bodies are never logged, so passwords cannot leak here, and a
 * failing disk never breaks the request being served.
 */
@Injectable()
export class ErrorLogService {
  private readonly logger = new Logger('ErrorLog');

  constructor(@Inject(ENV) private readonly env: Env) {}

  async write(source: 'api' | 'web', message: string, context: Record<string, unknown> = {}) {
    try {
      this.logger.error(`[${source}] ${message}`, context.stack ?? JSON.stringify(context));
      const time = new Date().toISOString();
      const line = JSON.stringify({ time, source, message, ...context });
      await mkdir(this.env.LOG_DIR, { recursive: true });
      await appendFile(join(this.env.LOG_DIR, `errors-${time.slice(0, 10)}.log`), `${line}\n`);
    } catch (error) {
      this.logger.warn(`Could not write the error log: ${String(error)}`);
    }
  }

  /** Newest first. */
  async recent(limit: number): Promise<ErrorLogEntry[]> {
    const names = await readdir(this.env.LOG_DIR).catch(() => []);
    const files = names.filter((n) => /^errors-[\d-]+\.log$/.test(n)).sort();
    const entries: ErrorLogEntry[] = [];
    while (files.length && entries.length < limit) {
      const text = await readFile(join(this.env.LOG_DIR, files.pop()!), 'utf8');
      for (const line of text.trimEnd().split('\n').reverse()) {
        try {
          entries.push(JSON.parse(line) as ErrorLogEntry);
        } catch {
          // a line cut off by a crash
        }
      }
    }
    return entries.slice(0, limit);
  }
}
