import type { AdminChapter } from '@su-viet/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API, buildChapter, Harness, type TestUser } from './harness.js';

let h: Harness;
let admin: TestUser;
let editor: TestUser;
beforeAll(async () => {
  h = await Harness.start();
  admin = await h.user('admin');
  editor = await h.user('editor');
});
afterAll(() => h?.stop());

const ADMIN = `${API}/admin`;
const send = (method: 'post' | 'put' | 'delete', path: string, body: object = {}) =>
  editor.client[method](`${ADMIN}${path}`).send(body);
const load = async (id: number) =>
  (await editor.client.get(`${ADMIN}/chapters/${id}`).expect(200)).body as AdminChapter;
const draft = () => buildChapter(h, admin, { publish: false });
const publish = (id: number) => admin.client.post(`${ADMIN}/chapters/${id}/publish`);
const base = { title: 'Chương', description: 'Mô tả', era: 'Thời kỳ' };

describe('US-23, US-61 chapters', () => {
  it('US-23 AC1: a new chapter is a hidden draft and can be edited', async () => {
    const { chapterId } = (await send('post', '/chapters', base).expect(201)).body;
    expect(await load(chapterId)).toMatchObject({ status: 'draft', visibility: 'hidden' });
    await send('put', `/chapters/${chapterId}`, { ...base, title: 'Tên mới' }).expect(204);
    expect((await load(chapterId)).title).toBe('Tên mới');
  });

  it.each(['title', 'description', 'era'])('US-23 AC2: %s is required', async (field) => {
    const res = await send('post', '/chapters', { ...base, [field]: ' ' }).expect(400);
    expect(Object.keys(res.body.fields)).toEqual([field]);
  });

  it('US-61 AC1: intro and summary reach the player with their sources', async () => {
    const c = await draft();
    await publish(c.chapterId).expect(204);
    const player = await h.user();
    const res = await player.client.get(`${API}/chapters/${c.chapterId}`).expect(200);
    expect(res.body).toMatchObject({
      intro: 'Giới thiệu thử',
      sources: [{ sourceId: c.sourceId }],
    });
  });

  it('a published chapter cannot be edited until it is unpublished', async () => {
    const c = await buildChapter(h, admin);
    const res = await send('put', `/chapters/${c.chapterId}`, base).expect(409);
    expect(res.body.code).toBe('CHAPTER_PUBLISHED');
    await send('put', `/scenes/${c.scenes[0]}/dialogues`, { lines: [] }).expect(409);
  });
});

describe('US-24 scenes', () => {
  it('AC1: adds, reorders and chooses the start scene', async () => {
    const c = await draft();
    const [a, b] = c.scenes;
    await send('put', `/chapters/${c.chapterId}/scenes/order`, { ids: [b, a] }).expect(204);
    await send('put', `/chapters/${c.chapterId}/start-scene`, { sceneId: b }).expect(204);
    const saved = await load(c.chapterId);
    expect(saved.scenes.map((s) => s.sceneId)).toEqual([b, a]);
    expect(saved.startSceneId).toBe(b);
  });

  it('AC2: a scene used by an option is not deleted and the place is listed', async () => {
    const c = await draft();
    const res = await send('delete', `/scenes/${c.scenes[1]}`).expect(409);
    expect(res.body.code).toBe('SCENE_IN_USE');
    expect(res.body.details).toEqual([
      { contentType: 'option', contentId: c.right[0], label: 'Cảnh 1 → Phương án B' },
    ]);
    expect((await load(c.chapterId)).scenes).toHaveLength(2);
  });

  it('refuses a scene of another chapter as start scene', async () => {
    const [a, b] = [await draft(), await draft()];
    const res = await send('put', `/chapters/${a.chapterId}/start-scene`, {
      sceneId: b.scenes[0],
    }).expect(400);
    expect(res.body.code).toBe('SCENE_NOT_IN_CHAPTER');
  });
});

describe('US-60 dialogue', () => {
  it('AC1: adds, edits, deletes and reorders lines, keeping Vietnamese marks', async () => {
    const c = await draft();
    const lines = (await load(c.chapterId)).scenes[0]!.lines;
    await send('put', `/scenes/${c.scenes[0]}/dialogues`, {
      lines: [
        { lineId: lines[1]!.lineId, speaker: 'Ngô Quyền', content: 'Sửa: thủy triều đang lên' },
        { speaker: '', content: 'Dòng mới “ẵ ợ ữ”' },
      ],
    }).expect(204);
    expect((await load(c.chapterId)).scenes[0]!.lines).toMatchObject([
      { lineId: lines[1]!.lineId, speaker: 'Ngô Quyền', content: 'Sửa: thủy triều đang lên' },
      { speaker: null, content: 'Dòng mới “ẵ ợ ữ”' },
    ]);
  });

  it('AC2: an empty line is reported by position and nothing is saved', async () => {
    const c = await draft();
    const before = await load(c.chapterId);
    const res = await send('put', `/scenes/${c.scenes[0]}/dialogues`, {
      lines: [{ content: 'Có' }, { content: '  ' }],
    }).expect(400);
    expect(Object.keys(res.body.fields)).toEqual(['lines.1.content']);
    expect(await load(c.chapterId)).toEqual(before);
  });
});

describe('US-25, US-26 choices and endings', () => {
  it('US-25 AC2: invalid choice points are refused and the old one stays', async () => {
    const c = await draft();
    const before = await load(c.chapterId);
    const wrong = {
      content: 'Sai',
      isCorrect: false,
      target: { type: 'ending', endingId: c.endings[0] },
    };
    for (const options of [[wrong], [wrong, wrong], [wrong, { content: 'x', isCorrect: true }]]) {
      await send('put', `/scenes/${c.scenes[0]}/choice-point`, { question: '?', options }).expect(
        400,
      );
    }
    expect(await load(c.chapterId)).toEqual(before);
  });

  it('refuses an ending of another chapter', async () => {
    const [a, b] = [await draft(), await draft()];
    const res = await send('put', `/scenes/${a.scenes[0]}/choice-point`, {
      question: '?',
      options: [
        { content: 'Đúng', isCorrect: true, target: { type: 'end' } },
        {
          content: 'Sai',
          isCorrect: false,
          target: { type: 'ending', endingId: b.endings[0] },
        },
      ],
    }).expect(400);
    expect(res.body.code).toBe('ENDING_NOT_IN_CHAPTER');
  });

  it('US-26 AC1, AC2: an ending is saved only with an explanation', async () => {
    const c = await draft();
    const res = await send('put', `/endings/${c.endings[0]}`, {
      title: 'Tên',
      consequence: 'Hệ quả',
      explanation: '',
    }).expect(400);
    expect(Object.keys(res.body.fields)).toEqual(['explanation']);
    await send('put', `/endings/${c.endings[0]}`, {
      title: 'Tên mới',
      consequence: 'Hệ quả',
      explanation: 'Vì…',
      sourceIds: [c.sourceId],
    }).expect(200);
    expect((await load(c.chapterId)).endings[0]).toMatchObject({
      title: 'Tên mới',
      sourceIds: [c.sourceId],
    });
  });
});

describe('US-27 sources', () => {
  it('AC2: a source in use is not deleted and every use is listed', async () => {
    const c = await draft();
    const res = await send('delete', `/sources/${c.sourceId}`).expect(409);
    expect(res.body.code).toBe('SOURCE_IN_USE');
    const types = (res.body.details as { contentType: string }[]).map((d) => d.contentType);
    expect(types.sort()).toEqual(['chapter', 'ending', 'ending', 'scene', 'scene']);
  });

  it('an unused source can be edited and deleted', async () => {
    const { sourceId } = (
      await send('post', '/sources', { title: 'Sách', pageOrUrl: 'tr. 1' }).expect(201)
    ).body;
    await send('put', `/sources/${sourceId}`, { title: 'Sách 2', pageOrUrl: 'tr. 2' }).expect(200);
    await send('delete', `/sources/${sourceId}`).expect(204);
    await send('delete', `/sources/${sourceId}`).expect(404);
  });
});

describe('US-28 needs checking', () => {
  it('AC1, AC2: a flag blocks publishing until a source is attached and the flag removed', async () => {
    const c = await draft();
    const ending = { title: 'Kết cục 1', consequence: 'Hệ quả', explanation: 'Giải thích' };
    const save = (extra: object) =>
      send('put', `/endings/${c.endings[0]}`, { ...ending, ...extra });
    const flagged = async () =>
      (await editor.client.get(`${ADMIN}/needs-check?chapterId=${c.chapterId}`).expect(200)).body;

    await save({ needsCheck: true, sourceIds: [] }).expect(200);
    expect(await flagged()).toMatchObject([{ contentType: 'ending', contentId: c.endings[0] }]);
    const blocked = await publish(c.chapterId).expect(409);
    expect(blocked.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'NEEDS_CHECK', contentId: c.endings[0] }),
      ]),
    );

    const noSource = await save({ needsCheck: false, sourceIds: [] }).expect(409);
    expect(noSource.body.code).toBe('SOURCE_REQUIRED');
    await save({ needsCheck: false, sourceIds: [c.sourceId] }).expect(200);
    expect(await flagged()).toEqual([]);
    await publish(c.chapterId).expect(204);
  });
});

describe('US-62 order and visibility', () => {
  it('AC1: the player list follows the saved order', async () => {
    const [a, b] = [await buildChapter(h, admin), await buildChapter(h, admin)];
    const all = (await editor.client.get(`${ADMIN}/chapters`)).body as { chapterId: number }[];
    const rest = all
      .map((c) => c.chapterId)
      .filter((id) => id !== a.chapterId && id !== b.chapterId);
    await send('put', '/chapters/order', { ids: [b.chapterId, a.chapterId, ...rest] }).expect(204);
    const list = (await h.client().get(`${API}/chapters`)).body as { chapterId: number }[];
    expect(list.slice(0, 2).map((c) => c.chapterId)).toEqual([b.chapterId, a.chapterId]);

    await send('put', `/chapters/${a.chapterId}/visibility`, { visibility: 'hidden' }).expect(204);
    const after = (await h.client().get(`${API}/chapters`)).body as { chapterId: number }[];
    expect(after.some((c) => c.chapterId === a.chapterId)).toBe(false);
  });

  it('AC2: a chapter that is not published cannot be opened', async () => {
    const c = await draft();
    const res = await send('put', `/chapters/${c.chapterId}/visibility`, {
      visibility: 'open',
    }).expect(409);
    expect(res.body.code).toBe('PUBLISH_FIRST');
  });

  it('an incomplete order list is refused', async () => {
    const c = await draft();
    await send('put', '/chapters/order', { ids: [c.chapterId] }).expect(400);
  });
});

describe('US-68 publish', () => {
  it('AC1, AC3, AC4: publishes a complete chapter, logs who did it, and can withdraw it', async () => {
    const c = await draft();
    const check = await editor.client.get(`${ADMIN}/chapters/${c.chapterId}/check`).expect(200);
    expect(check.body.issues).toEqual([]);
    const visible = async () =>
      ((await h.client().get(`${API}/chapters`)).body as { chapterId: number }[]).some(
        (x) => x.chapterId === c.chapterId,
      );
    await publish(c.chapterId).expect(204);
    expect(await visible()).toBe(true);
    await admin.client.post(`${ADMIN}/chapters/${c.chapterId}/unpublish`).expect(204);
    expect(await visible()).toBe(false);
    const { publishLogs } = await load(c.chapterId);
    expect(publishLogs.map((l) => [l.action, l.userName])).toEqual([
      ['unpublish', 'Người thử'],
      ['publish', 'Người thử'],
    ]);
    expect(Math.abs(Date.now() - Date.parse(`${publishLogs[0]!.createdAt}Z`))).toBeLessThan(60_000);
  });

  it('AC2, US-61 AC2: every missing condition is listed at once', async () => {
    const { chapterId } = (await send('post', '/chapters', base).expect(201)).body;
    const empty = await publish(chapterId).expect(409);
    expect(empty.body.code).toBe('CHAPTER_NOT_READY');
    const codes = (body: { details: { code: string }[] }) => body.details.map((d) => d.code).sort();
    expect(codes(empty.body)).toEqual(['NO_START_SCENE', 'NO_SUMMARY']);

    await send('post', `/chapters/${chapterId}/scenes`, {
      title: 'Cảnh trống',
      assetId: await h.asset(),
    }).expect(201);
    await send('post', `/chapters/${chapterId}/endings`, {
      title: 'Không nguồn',
      consequence: 'a',
      explanation: 'b',
    }).expect(201);
    const partial = await publish(chapterId).expect(409);
    expect(codes(partial.body)).toEqual([
      'ENDING_WITHOUT_SOURCE',
      'NO_SUMMARY',
      'NO_WAY_TO_FINISH',
      'SCENE_WITHOUT_CHOICE',
    ]);
    expect((await load(chapterId)).status).toBe('draft');
  });

  it('AC5: the full check points at scenes nobody can reach', async () => {
    const c = await draft();
    await send('put', `/chapters/${c.chapterId}/start-scene`, { sceneId: c.scenes[1] }).expect(204);
    const res = await editor.client.get(`${ADMIN}/chapters/${c.chapterId}/check`).expect(200);
    expect(res.body.issues).toMatchObject([
      { level: 'warning', code: 'SCENE_UNREACHABLE', contentId: c.scenes[0], label: 'Cảnh 1' },
    ]);
  });
});
