import { resolve } from 'node:path';
import { modelFileSchema, sceneFileSchema, type SceneView } from '@su-viet/shared';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContentService } from '../../src/admin/content.service.js';
import { SEED_DIR } from '../../src/database/migrations/paths.js';
import { readSeed, seedChapter } from '../../src/seed/seed.js';
import { API, Harness, type TestUser } from './harness.js';

const publicDir = resolve(SEED_DIR, '../../../web/public');
const seed = readSeed(resolve(SEED_DIR, 'bach-dang-938.json'));

let h: Harness;
let admin: TestUser;
let chapterId: number;
beforeAll(async () => {
  h = await Harness.start();
  admin = await h.user('admin');
  const options = { publicDir, publishAs: admin.userId };
  chapterId = (await seedChapter(h.app.get(ContentService), seed, options)).chapterId;
});
afterAll(() => h?.stop());

describe('the Bạch Đằng chapter', () => {
  it('US-01: is open to guests, next to the chapters that are coming soon', async () => {
    const list = (await h.client().get(`${API}/chapters`)).body;
    expect(list).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: seed.chapter.title, visibility: 'open' }),
        expect.objectContaining({ title: 'Khởi nghĩa Lam Sơn', visibility: 'soon' }),
      ]),
    );
  });

  it('every historical item has a real source or is flagged', () => {
    const items = [
      seed.chapter,
      ...Object.values(seed.endings),
      ...seed.scenes,
      ...seed.scenes.flatMap((s) => [...s.lines, ...s.options]),
    ] as { sources: string[]; needsCheck?: boolean }[];
    items.forEach((i) => expect(i.sources.length > 0 || i.needsCheck).toBe(true));
    Object.values(seed.sources).forEach((s) => expect(s.pageOrUrl).toMatch(/^https:\/\//));
  });

  it('what-if endings are marked as invented by the game', () => {
    Object.values(seed.endings).forEach((e) =>
      expect(e.consequence).toMatch(/^Giả định của trò chơi: /),
    );
  });

  it('every 3D file follows the scene format and uses models that exist', () => {
    for (const { asset } of seed.scenes) {
      const scene = sceneFileSchema.parse(
        JSON.parse(readFileSync(resolve(publicDir, `.${asset.path}`), 'utf8')),
      );
      for (const path of new Set([scene.player.model, ...scene.objects.map((o) => o.model)])) {
        modelFileSchema.parse(JSON.parse(readFileSync(resolve(publicDir, `.${path}`), 'utf8')));
      }
    }
  });

  it('can be played from start to end, and every wrong option leads to its ending', async () => {
    const player = await h.user();
    let scene = (await player.client.post(`${API}/chapters/${chapterId}/start`).expect(200)).body
      .scene as SceneView;
    for (const expected of seed.scenes) {
      expect(scene.title).toBe(expected.title);
      const send = async (content: string) => {
        const { optionId } = scene.choicePoint.options.find((o) => o.content === content)!;
        return (
          await player.client
            .post(`${API}/choice-points/${scene.choicePoint.choicePointId}/answer`)
            .send({ optionId, requestKey: randomUUID() })
            .expect(200)
        ).body;
      };
      for (const wrong of expected.options.filter((o) => o.ending)) {
        const { ending } = await send(wrong.content);
        expect(ending.title).toBe(seed.endings[wrong.ending!]!.title);
        expect(ending.sources.length).toBeGreaterThan(0);
      }
      const result = await send(expected.options.find((o) => o.next)!.content);
      if (result.completed) break;
      scene = (await player.client.get(`${API}/scenes/${result.nextSceneId}`).expect(200)).body;
    }
    const summary = await player.client.get(`${API}/chapters/${chapterId}/summary`).expect(200);
    expect(summary.body.wrongCount).toBe(8);
    expect(summary.body.endings).toHaveLength(5);
  });

  it('seeding again changes nothing', async () => {
    const again = await seedChapter(h.app.get(ContentService), seed, {
      publicDir,
      publishAs: admin.userId,
    });
    expect(again).toEqual({ chapterId, created: false });
  });
});
