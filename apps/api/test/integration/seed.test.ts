import { resolve } from 'node:path';
import { modelFileSchema, sceneFileSchema, type SceneView } from '@su-viet/shared';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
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

  it('every historical item has a real source or is flagged; only dialogue may be declared fiction', () => {
    const items = [
      seed.chapter,
      ...Object.values(seed.endings),
      ...seed.scenes,
      ...seed.scenes.flatMap((s) => [...s.lines, ...s.options]),
    ] as { sources: string[]; needsCheck?: boolean; fiction?: boolean; content?: string }[];
    const lines = new Set<unknown>(seed.scenes.flatMap((s) => s.lines));
    for (const item of items) {
      const about = JSON.stringify(item);
      if (item.fiction) {
        expect(lines.has(item), about).toBe(true);
        expect(item.sources, about).toEqual([]);
        // A year is a historical claim, so it needs a source.
        expect(item.content).not.toMatch(/\d/);
      } else {
        expect(item.sources.length > 0 || item.needsCheck, about).toBe(true);
      }
    }
    // The player is told what was invented.
    expect(seed.chapter.intro).toContain('nhân vật hư cấu');
    expect(seed.chapter.summary).toContain('Phần hư cấu:');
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
      const file = (path: string) => resolve(publicDir, `.${path}`);
      const models = [
        scene.player.model,
        ...scene.objects.flatMap((o) => [o.model, ...o.carries.map((c) => c.model)]),
        ...scene.actors.map((a) => a.model),
      ];
      for (const path of new Set(models)) {
        const glb = path.endsWith('.glb')
          ? path
          : (
              modelFileSchema.parse(JSON.parse(readFileSync(file(path), 'utf8'))) as {
                glb?: string;
              }
            ).glb;
        if (glb) expect(readFileSync(file(glb)).subarray(0, 4).toString()).toBe('glTF');
      }
      const pictures = [scene.cover, ...Object.values(scene.portraits)];
      if (scene.skyImage) pictures.push(`${scene.skyImage}.webp`, `${scene.skyImage}.hdr`);
      for (const path of pictures) if (path) expect(existsSync(file(path)), path).toBe(true);
    }
  });

  it('everybody who speaks has a portrait, and planned shots point at existing lines', () => {
    for (const { asset, lines } of seed.scenes) {
      const scene = sceneFileSchema.parse(
        JSON.parse(readFileSync(resolve(publicDir, `.${asset.path}`), 'utf8')),
      );
      lines.forEach((l) => l.speaker && expect(scene.portraits).toHaveProperty([l.speaker]));
      for (const { line } of scene.shots) {
        if (typeof line === 'number') expect(line).toBeLessThan(lines.length);
      }
    }
  });

  // Where the story splits, the first run takes one way and the second run the other.
  it.each([
    ['first', 0],
    ['last', -1],
  ])(
    'can be played from start to end taking the %s right option; every wrong option leads to its ending',
    async (_name, way) => {
      const player = await h.user();
      let scene = (await player.client.post(`${API}/chapters/${chapterId}/start`).expect(200)).body
        .scene as SceneView;
      let expected = seed.scenes[0]!;
      const met: string[] = [];
      for (;;) {
        expect(scene.title).toBe(expected.title);
        expect(scene.lines.map((l) => l.content)).toEqual(expected.lines.map((l) => l.content));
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
          met.push(wrong.ending!);
        }
        const right = expected.options.filter((o) => o.next).at(way)!;
        const result = await send(right.content);
        expect(result.completed).toBe(right.next === 'end');
        if (result.completed) break;
        scene = (await player.client.get(`${API}/scenes/${result.nextSceneId}`).expect(200)).body;
        expected = seed.scenes.find((s) => s.key === right.next)!;
      }
      const summary = await player.client.get(`${API}/chapters/${chapterId}/summary`).expect(200);
      expect(met.length).toBeGreaterThan(20);
      expect(summary.body.wrongCount).toBe(met.length);
      expect(summary.body.endings).toHaveLength(new Set(met).size);
    },
  );

  it('every ending can be reached from some option', () => {
    const used = new Set(seed.scenes.flatMap((s) => s.options.map((o) => o.ending)));
    Object.keys(seed.endings).forEach((key) => expect(used).toContain(key));
  });

  it('seeding again changes nothing', async () => {
    const again = await seedChapter(h.app.get(ContentService), seed, {
      publicDir,
      publishAs: admin.userId,
    });
    expect(again).toEqual({ chapterId, created: false });
  });

  it('--replace keeps the old chapter, hidden, and opens the new one', async () => {
    const player = await h.user();
    await player.client.post(`${API}/chapters/${chapterId}/start`).expect(200);
    const content = h.app.get(ContentService);
    const options = { publicDir, publishAs: admin.userId, replace: true };
    const before = (await content.listChapters()).map((c) => c.chapterId);
    const fresh = await seedChapter(content, seed, options);
    const after = (await content.listChapters()).map((c) => c.chapterId);
    expect(after.indexOf(fresh.chapterId)).toBe(before.indexOf(chapterId));
    expect(fresh.created).toBe(true);
    expect(fresh.chapterId).not.toBe(chapterId);
    const old = await content.getChapter(chapterId);
    expect(old).toMatchObject({
      title: `${seed.chapter.title} (bản cũ)`,
      visibility: 'hidden',
      intro: seed.chapter.intro,
    });
    expect(old.scenes).toHaveLength(seed.scenes.length);
    const list = (await h.client().get(`${API}/chapters`)).body as { title: string }[];
    expect(list.filter((c) => c.title.startsWith(seed.chapter.title))).toHaveLength(1);
    expect(list.filter((c) => c.title === 'Khởi nghĩa Lam Sơn')).toHaveLength(1);
  });
});
