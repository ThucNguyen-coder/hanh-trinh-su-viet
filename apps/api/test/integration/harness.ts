import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AdminChapter, Role } from '@su-viet/shared';
import sql from 'mssql';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { AuthService } from '../../src/auth/auth.service.js';
import { MailService } from '../../src/mail/mail.service.js';
import type { Env } from '../../src/config/env.js';
import { DatabaseService } from '../../src/database/database.service.js';
import { toMssqlConfig } from '../../src/database/mssql-config.js';
import { testEnv } from './env.js';

export const API = '/api/v1';
export const PASSWORD = 'mat-khau-thu-1';
export type Client = ReturnType<typeof request.agent>;

export interface TestUser {
  userId: number;
  email: string;
  client: Client;
}

export class Harness {
  private constructor(
    readonly app: INestApplication,
    readonly db: DatabaseService,
    /** Direct access, only to look at (or damage) stored rows in tests. */
    readonly pool: sql.ConnectionPool,
    readonly env: Env,
    private readonly passwordHash: string,
  ) {}

  static async start(): Promise<Harness> {
    const env = testEnv();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register(env)],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, env);
    await app.listen(0);
    const pool = await new sql.ConnectionPool(toMssqlConfig(env, 'migration')).connect();
    const hash = await app.get(AuthService).hashPassword(PASSWORD);
    return new Harness(app, app.get(DatabaseService), pool, env, hash);
  }

  async stop(): Promise<void> {
    await this.pool.close();
    await this.app.close();
  }

  /** A browser that keeps cookies. */
  client(): Client {
    return request.agent(this.app.getHttpServer());
  }

  email = () => `${randomUUID()}@example.com`;

  /** A verified account that is already signed in. */
  async user(role: Role = 'player', displayName = 'Người thử'): Promise<TestUser> {
    const email = this.email();
    const { UserId } = await this.db.callOne<{ UserId: number }>('usp_Admin_SeedUser', {
      DisplayName: displayName,
      Email: email,
      PasswordHash: this.passwordHash,
      Role: role,
    });
    const client = this.client();
    await client.post(`${API}/auth/login`).send({ email, password: PASSWORD }).expect(200);
    return { userId: UserId, email, client };
  }

  async rows<T>(query: string, params: Record<string, unknown> = {}): Promise<T[]> {
    const req = this.pool.request();
    for (const [key, value] of Object.entries(params)) req.input(key, value);
    return (await req.query<T>(query)).recordset;
  }

  /** Some emails are sent after the answer, see MailService.sendLater. */
  mailIdle = () => this.app.get(MailService).idle();

  mailsTo(email: string): { subject: string; text: string }[] {
    if (!existsSync(this.env.MAIL_OUTBOX_DIR)) return [];
    return readdirSync(this.env.MAIL_OUTBOX_DIR)
      .sort()
      .map((file) => JSON.parse(readFileSync(join(this.env.MAIL_OUTBOX_DIR, file), 'utf8')))
      .filter((mail) => mail.to === email);
  }

  tokenFor(email: string): string {
    const text = this.mailsTo(email).at(-1)?.text ?? '';
    const token = /token=([0-9a-f]{64})/.exec(text)?.[1];
    if (!token) throw new Error(`No link was emailed to ${email}`);
    return token;
  }

  async asset(): Promise<number> {
    const { AssetId } = await this.db.callOne<{ AssetId: number }>('usp_Content_RegisterAsset', {
      Name: 'Cảnh thử',
      Type: 'scene-json',
      SizeBytes: 10,
      Path: `/assets/scenes/${randomUUID()}.json`,
    });
    return AssetId;
  }
}

/** Ids of the chapter built by buildChapter. */
export interface BuiltChapter {
  chapterId: number;
  sourceId: number;
  scenes: [number, number];
  points: [number, number];
  /** Right and wrong option of each scene. */
  right: [number, number];
  wrong: [number, number];
  endings: [number, number];
}

/**
 * A complete two-scene chapter with clearly fictional text, built through the
 * same admin API the editors use.
 */
export async function buildChapter(
  h: Harness,
  admin: TestUser,
  options: { publish?: boolean; title?: string } = {},
): Promise<BuiltChapter> {
  const { client } = admin;
  const post = async (path: string, body: object) =>
    (await client.post(`${API}/admin${path}`).send(body).expect(201)).body;
  const put = (path: string, body: object, status: number) =>
    client.put(`${API}/admin${path}`).send(body).expect(status);

  const base = {
    title: options.title ?? `Chương thử ${randomUUID().slice(0, 8)}`,
    description: 'Mô tả thử',
    era: 'Thời kỳ thử',
  };
  const { chapterId } = await post('/chapters', base);
  const { sourceId } = await post('/sources', {
    title: 'Tài liệu thử',
    author: 'Tác giả thử',
    year: '2000',
    pageOrUrl: 'https://example.com/tai-lieu',
  });
  await put(
    `/chapters/${chapterId}`,
    { ...base, intro: 'Giới thiệu thử', summary: 'Tóm tắt thử', sourceIds: [sourceId] },
    204,
  );
  const ending = (title: string) =>
    post(`/chapters/${chapterId}/endings`, {
      title,
      consequence: `Hệ quả của ${title}`,
      explanation: `Giải thích của ${title}`,
      sourceIds: [sourceId],
    });
  const e1 = (await ending('Kết cục 1')).endingId;
  const e2 = (await ending('Kết cục 2')).endingId;
  const scene = async (title: string) =>
    (
      await post(`/chapters/${chapterId}/scenes`, {
        title,
        assetId: await h.asset(),
        sourceIds: [sourceId],
      })
    ).sceneId;
  const s1 = await scene('Cảnh 1');
  const s2 = await scene('Cảnh 2');
  for (const [sceneId, target, endingId] of [
    [s1, { type: 'scene', sceneId: s2 }, e1],
    [s2, { type: 'end' }, e2],
  ]) {
    await put(
      `/scenes/${sceneId}/dialogues`,
      {
        lines: [
          { speaker: null, content: 'Chú thích mở đầu' },
          { speaker: 'Người kể', content: 'Tiếng Việt có dấu: ngự, thuyền, cọc' },
        ],
      },
      204,
    );
    await put(
      `/scenes/${sceneId}/choice-point`,
      {
        question: 'Bạn làm gì?',
        options: [
          { content: 'Phương án A', isCorrect: false, target: { type: 'ending', endingId } },
          { content: 'Phương án B', isCorrect: true, target },
        ],
      },
      200,
    );
  }
  const chapter: AdminChapter = (await client.get(`${API}/admin/chapters/${chapterId}`).expect(200))
    .body;
  const [c1, c2] = chapter.scenes.map((s) => s.choicePoint!);
  const pick = (point: typeof c1, correct: boolean) =>
    point!.options.find((o) => o.isCorrect === correct)!.optionId;
  if (options.publish !== false) {
    await client.post(`${API}/admin/chapters/${chapterId}/publish`).expect(204);
  }
  return {
    chapterId,
    sourceId,
    scenes: [s1, s2],
    points: [c1!.choicePointId, c2!.choicePointId],
    right: [pick(c1, true), pick(c2, true)],
    wrong: [pick(c1, false), pick(c2, false)],
    endings: [e1, e2],
  };
}
