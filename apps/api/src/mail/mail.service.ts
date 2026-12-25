import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { ErrorLogService } from '../common/error-log.service.js';
import type { Env } from '../config/env.js';
import { ENV } from '../config/env.token.js';

interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Sends through SMTP when MAIL_HOST is set. Otherwise each email becomes a JSON
 * file in the outbox folder, so sign-up can be tried without a mail server.
 */
@Injectable()
export class MailService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly errorLog: ErrorLogService,
  ) {}

  private readonly pending = new Set<Promise<boolean>>();

  /** For answers that must not reveal, by taking longer, that an email was sent. */
  sendLater(mail: Mail): void {
    const sending = this.send(mail).finally(() => this.pending.delete(sending));
    this.pending.add(sending);
  }

  /** Resolves when nothing is being sent any more: used on shutdown and in tests. */
  async idle(): Promise<void> {
    await Promise.all(this.pending);
  }
  onApplicationShutdown = () => this.idle();

  /** Returns false instead of throwing: the account exists and the user can ask again. */
  async send(mail: Mail): Promise<boolean> {
    try {
      if (this.env.MAIL_HOST) {
        const transport = nodemailer.createTransport({
          host: this.env.MAIL_HOST,
          port: this.env.MAIL_PORT,
          secure: this.env.MAIL_PORT === 465,
          ...(this.env.MAIL_USER
            ? { auth: { user: this.env.MAIL_USER, pass: this.env.MAIL_PASSWORD ?? '' } }
            : {}),
        });
        await transport.sendMail({ from: this.env.MAIL_FROM, ...mail });
      } else {
        await mkdir(this.env.MAIL_OUTBOX_DIR, { recursive: true });
        const file = join(
          this.env.MAIL_OUTBOX_DIR,
          `${Date.now()}-${process.hrtime.bigint()}.json`,
        );
        await writeFile(file, JSON.stringify(mail, null, 2));
      }
      return true;
    } catch (error) {
      await this.errorLog.write('api', 'Could not send an email', { cause: String(error) });
      return false;
    }
  }
}
