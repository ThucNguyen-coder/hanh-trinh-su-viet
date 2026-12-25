import { randomUUID } from 'node:crypto';
import type {
  AdminFeedback,
  AdminChapter,
  ChapterStats,
  EndingCollection,
  Trial,
} from '@su-viet/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API, buildChapter, Harness, type BuiltChapter, type TestUser } from './harness.js';

let h: Harness;
let admin: TestUser;
let editor: TestUser;
beforeAll(async () => {
  h = await Harness.start();
  admin = await h.user('admin');
  editor = await h.user('editor');
});
afterAll(() => h?.stop());

const count = async (table: string) =>
  (await h.rows<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.${table}`))[0]!.n;
const load = async (id: number): Promise<AdminChapter> =>
  (await editor.client.get(`${API}/admin/chapters/${id}`).expect(200)).body;
const answer = (user: TestUser, point: number, optionId: number) =>
  user.client
    .post(`${API}/choice-points/${point}/answer`)
    .send({ optionId, requestKey: randomUUID() })
    .expect(200);
/** One wrong answer, then the whole chapter. */
const finish = async (user: TestUser, c: BuiltChapter) => {
  await user.client.post(`${API}/chapters/${c.chapterId}/start`).expect(200);
  await answer(user, c.points[0], c.wrong[0]);
  await answer(user, c.points[0], c.right[0]);
  await answer(user, c.points[1], c.right[1]);
};

describe('US-05 guest trial', () => {
  it('AC1, AC2: a guest plays the first scene and nothing is stored', async () => {
    const c = await buildChapter(h, admin);
    const all = (await admin.client.get(`${API}/admin/chapters`)).body as { chapterId: number }[];
    const rest = all.map((x) => x.chapterId).filter((id) => id !== c.chapterId);
    await admin.client
      .put(`${API}/admin/chapters/order`)
      .send({ ids: [c.chapterId, ...rest] })
      .expect(204);
    const before = [await count('Progress'), await count('ChoiceLogs')];

    const guest = h.client();
    const res = await guest.get(`${API}/trial`).expect(200);
    const trial = res.body as Trial;
    expect(trial.scene.sceneId).toBe(c.scenes[0]);
    expect(trial.scene.choicePoint!.options).toHaveLength(2);
    expect(res.text).not.toMatch(/isCorrect|nextSceneId|endingId/);

    const send = (optionId: number) => guest.post(`${API}/trial/answer`).send({ optionId });
    const wrong = await send(c.wrong[0]).expect(200);
    expect(wrong.body).toMatchObject({ correct: false, ending: { title: 'Kết cục 1' } });
    expect((await send(c.right[0]).expect(200)).body).toEqual({ correct: true });
    // The rest of the chapter cannot be explored without an account.
    await send(c.right[1]).expect(400);
    expect([await count('Progress'), await count('ChoiceLogs')]).toEqual(before);
  });
});

describe('US-19 collection of endings', () => {
  it('AC1, AC2: met endings can be reread, the others give nothing away', async () => {
    const c = await buildChapter(h, admin);
    const player = await h.user();
    await finish(player, c);
    const res = await player.client.get(`${API}/me/endings`).expect(200);
    const mine = (res.body as EndingCollection[]).find((x) => x.chapterId === c.chapterId)!;
    expect(mine.endings).toEqual([{ endingId: c.endings[0], title: 'Kết cục 1' }, null]);

    const open = await player.client.get(`${API}/me/endings/${c.endings[0]}`).expect(200);
    expect(open.body).toMatchObject({
      explanation: 'Giải thích của Kết cục 1',
      sources: [{ sourceId: c.sourceId }],
    });
    const locked = await player.client.get(`${API}/me/endings/${c.endings[1]}`).expect(404);
    expect(locked.text).not.toContain('Kết cục 2');
    await player.client.get(`${API}/me/endings/999999`).expect(404);
  });
});

describe('US-29 review flow', () => {
  const act = (user: TestUser, id: number, action: string, body: object = {}) =>
    user.client.post(`${API}/admin/chapters/${id}/${action}`).send(body);

  it('AC1, AC3: an editor submits, an admin approves, players see it', async () => {
    const c = await buildChapter(h, admin, { publish: false });
    await act(editor, c.chapterId, 'submit').expect(204);
    const pending = await load(c.chapterId);
    expect(pending.status).toBe('pending');
    expect(pending.publishLogs[0]).toMatchObject({ action: 'submit', userName: 'Người thử' });
    const player = await h.user();
    await player.client.get(`${API}/chapters/${c.chapterId}`).expect(404);

    await act(admin, c.chapterId, 'publish').expect(204);
    await player.client.get(`${API}/chapters/${c.chapterId}`).expect(200);
  });

  it('AC2: an editor cannot publish or withdraw', async () => {
    const c = await buildChapter(h, admin, { publish: false });
    await act(editor, c.chapterId, 'publish').expect(403);
    expect((await load(c.chapterId)).status).toBe('draft');
    await act(admin, c.chapterId, 'publish').expect(204);
    await act(editor, c.chapterId, 'unpublish').expect(403);
    expect((await load(c.chapterId)).status).toBe('published');
  });

  it('AC4: approving an incomplete chapter is blocked with the reasons', async () => {
    const { body } = await editor.client
      .post(`${API}/admin/chapters`)
      .send({ title: 'Thiếu', description: 'Mô tả', era: 'Thời kỳ' });
    await act(editor, body.chapterId, 'submit').expect(204);
    const res = await act(admin, body.chapterId, 'publish').expect(409);
    expect(res.body.details.length).toBeGreaterThan(0);
    expect((await load(body.chapterId)).status).toBe('pending');
  });

  it('AC5: rejecting needs a reason, which the editor then sees', async () => {
    const c = await buildChapter(h, admin, { publish: false });
    await act(admin, c.chapterId, 'reject', { reason: 'Sớm quá' }).expect(409);
    await act(editor, c.chapterId, 'submit').expect(204);
    await act(admin, c.chapterId, 'reject', { reason: ' ' }).expect(400);
    await act(editor, c.chapterId, 'reject', { reason: 'Tự trả' }).expect(403);
    await act(admin, c.chapterId, 'reject', { reason: 'Thiếu nguồn cảnh 2' }).expect(204);
    const chapter = await load(c.chapterId);
    expect(chapter.status).toBe('draft');
    expect(chapter.publishLogs[0]).toMatchObject({
      action: 'reject',
      reason: 'Thiếu nguồn cảnh 2',
    });
  });
});

describe('US-51 delete content', () => {
  const del = (path: string) => editor.client.delete(`${API}/admin${path}`);

  it('AC1: a draft chapter disappears with everything in it', async () => {
    const c = await buildChapter(h, admin, { publish: false });
    await del(`/chapters/${c.chapterId}`).expect(204);
    await editor.client.get(`${API}/admin/chapters/${c.chapterId}`).expect(404);
    const links = await h.rows(`SELECT 1 AS x FROM dbo.ContentSources WHERE SourceId = @id`, {
      id: c.sourceId,
    });
    expect(links).toEqual([]);
  });

  it('AC2: published content is blocked until the chapter is withdrawn', async () => {
    const c = await buildChapter(h, admin);
    const player = await h.user();
    await finish(player, c);
    for (const path of [
      `/chapters/${c.chapterId}`,
      `/scenes/${c.scenes[1]}/choice-point`,
      `/endings/${c.endings[0]}`,
    ]) {
      expect((await del(path).expect(409)).body.code).toBe('CHAPTER_PUBLISHED');
    }
    await admin.client.post(`${API}/admin/chapters/${c.chapterId}/unpublish`).expect(204);
    await del(`/chapters/${c.chapterId}`).expect(204);
    const list = await player.client.get(`${API}/chapters`).expect(200);
    expect(list.body.map((x: { chapterId: number }) => x.chapterId)).not.toContain(c.chapterId);
  });

  it('AC2: an ending in use is kept and its options are listed; then it can go', async () => {
    const c = await buildChapter(h, admin, { publish: false });
    const res = await del(`/endings/${c.endings[0]}`).expect(409);
    expect(res.body).toMatchObject({
      code: 'ENDING_IN_USE',
      details: [{ contentType: 'option', contentId: c.wrong[0] }],
    });
    await del(`/scenes/${c.scenes[0]}/choice-point`).expect(204);
    await del(`/endings/${c.endings[0]}`).expect(204);
    const chapter = await load(c.chapterId);
    expect(chapter.scenes[0]!.choicePoint).toBeFalsy();
    expect(chapter.endings.map((e) => e.endingId)).toEqual([c.endings[1]]);
  });
});

describe('US-46, US-53 feedback', () => {
  const send = (user: TestUser, body: object) => user.client.post(`${API}/feedbacks`).send(body);
  const list = async (query: object = {}): Promise<AdminFeedback[]> =>
    (await editor.client.get(`${API}/admin/feedbacks`).query(query).expect(200)).body.feedbacks;

  it('US-46 AC1, US-53 AC1: feedback keeps its place and can be filtered by state', async () => {
    const c = await buildChapter(h, admin, { title: 'Chương góp ý' });
    const player = await h.user('player', 'Người góp ý');
    const message = `Sai năm ${randomUUID()}`;
    await send(player, { type: 'history', message, endingId: c.endings[0] }).expect(204);
    const mine = (await list({ type: 'history', status: 'new' })).find(
      (f) => f.message === message,
    )!;
    expect(mine).toMatchObject({
      chapterId: c.chapterId,
      endingId: c.endings[0],
      sceneId: null,
      placeLabel: 'Chương góp ý, kết cục Kết cục 1',
      placeExists: true,
      userName: 'Người góp ý',
    });
    await editor.client
      .patch(`${API}/admin/feedbacks/${mine.feedbackId}`)
      .send({ status: 'processing' })
      .expect(204);
    const has = async (query: object) => (await list(query)).some((f) => f.message === message);
    expect(await has({ status: 'processing' })).toBe(true);
    expect(await has({ status: 'new' })).toBe(false);
    expect(await has({ type: 'display' })).toBe(false);
  });

  it('US-46 AC2: an empty description or a missing place is refused', async () => {
    const player = await h.user();
    const res = await send(player, { type: 'other', message: '  ', sceneId: 1 }).expect(400);
    expect(res.body.fields).toHaveProperty('message');
    await send(player, { type: 'other', message: 'Không vị trí' }).expect(400);
    await send(player, { type: 'other', message: 'Cảnh lạ', sceneId: 999999 }).expect(404);
    await h.client().post(`${API}/feedbacks`).send({}).expect(401);
  });

  it('US-53 AC2: feedback about deleted content is still readable', async () => {
    const c = await buildChapter(h, admin);
    const message = randomUUID();
    const player = await h.user();
    await send(player, { type: 'display', message, sceneId: c.scenes[0] }).expect(204);
    await admin.client.post(`${API}/admin/chapters/${c.chapterId}/unpublish`).expect(204);
    await editor.client.delete(`${API}/admin/chapters/${c.chapterId}`).expect(204);
    const mine = (await list()).find((f) => f.message === message);
    expect(mine).toMatchObject({ placeExists: false, sceneId: c.scenes[0] });
  });

  it('players cannot read feedback', async () => {
    const player = await h.user();
    await player.client.get(`${API}/admin/feedbacks`).expect(403);
  });
});

describe('US-35 statistics', () => {
  const stats = async (id: number): Promise<ChapterStats> =>
    (await admin.client.get(`${API}/admin/stats`).expect(200)).body.find(
      (x: ChapterStats) => x.chapterId === id,
    );

  it('AC1: numbers match the recorded choices; replaying does not undo a completion', async () => {
    const c = await buildChapter(h, admin);
    const [a, b] = [await h.user(), await h.user()];
    await finish(a, c);
    await a.client.post(`${API}/chapters/${c.chapterId}/restart`).expect(200);
    await b.client.post(`${API}/chapters/${c.chapterId}/start`).expect(200);
    await answer(b, c.points[0], c.wrong[0]);
    expect(await stats(c.chapterId)).toMatchObject({
      players: 2,
      completed: 1,
      choicePoints: [
        { choicePointId: c.points[0], answers: 3, wrong: 2 },
        { choicePointId: c.points[1], answers: 1, wrong: 0 },
      ],
    });
  });

  it('AC2: a chapter nobody played has plain zeros', async () => {
    const c = await buildChapter(h, admin, { publish: false });
    expect(await stats(c.chapterId)).toMatchObject({
      players: 0,
      completed: 0,
      choicePoints: [
        { answers: 0, wrong: 0 },
        { answers: 0, wrong: 0 },
      ],
    });
  });

  it('only admins may look', async () => {
    await editor.client.get(`${API}/admin/stats`).expect(403);
  });
});

describe('US-54 progress of one player', () => {
  it('AC1: shows chapters, save point and latest choices, never a password', async () => {
    const c = await buildChapter(h, admin, { title: 'Chương hỗ trợ' });
    const player = await h.user();
    await player.client.post(`${API}/chapters/${c.chapterId}/start`).expect(200);
    await answer(player, c.points[0], c.wrong[0]);
    const res = await admin.client.get(`${API}/admin/users/${player.userId}/progress`).expect(200);
    expect(res.body).toMatchObject({
      user: { email: player.email },
      chapters: [
        { title: 'Chương hỗ trợ', status: 'playing', sceneTitle: 'Cảnh 1', atChoicePoint: true },
      ],
      recentChoices: [{ question: 'Bạn làm gì?', option: 'Phương án A', isCorrect: false }],
    });
    expect(res.text).not.toMatch(/password|\$2[aby]\$/i);
    await editor.client.get(`${API}/admin/users/${player.userId}/progress`).expect(403);
    await admin.client.get(`${API}/admin/users/999999/progress`).expect(404);
  });
});

describe('US-63 public sources', () => {
  it('AC1, AC2: only sources of published chapters are listed, without signing in', async () => {
    const c = await buildChapter(h, admin, { publish: false });
    const ids = async () =>
      (await h.client().get(`${API}/sources`).expect(200)).body.map(
        (s: { sourceId: number }) => s.sourceId,
      );
    expect(await ids()).not.toContain(c.sourceId);
    await admin.client.post(`${API}/admin/chapters/${c.chapterId}/publish`).expect(204);
    expect(await ids()).toContain(c.sourceId);
  });
});

describe('US-52 3D files', () => {
  const glb = (extra = 0) => {
    const data = Buffer.alloc(12 + extra);
    data.write('glTF', 0, 'latin1');
    data.writeUInt32LE(2, 4);
    data.writeUInt32LE(data.length, 8);
    return data;
  };
  const upload = (data: Buffer, name = 'Thuyền chiến') =>
    editor.client
      .post(`${API}/admin/assets`)
      .query({ name })
      .set('Content-Type', 'application/octet-stream')
      .send(data);
  const find = async (id: number) =>
    (await editor.client.get(`${API}/admin/assets`).expect(200)).body.find(
      (a: { assetId: number }) => a.assetId === id,
    );

  it('AC1: an uploaded model is listed, can be renamed, downloaded and deleted', async () => {
    const { assetId } = (await upload(glb(88)).expect(201)).body;
    const asset = await find(assetId);
    expect(asset).toMatchObject({ name: 'Thuyền chiến', type: 'glb', sizeBytes: 100 });
    const file = await h.client().get(asset.path).expect(200);
    expect(file.headers['content-type']).toContain('model/gltf-binary');
    expect(file.headers['cache-control']).toContain('immutable');

    await editor.client
      .patch(`${API}/admin/assets/${assetId}`)
      .send({ name: 'Thuyền nhẹ' })
      .expect(204);
    expect((await find(assetId)).name).toBe('Thuyền nhẹ');
    await editor.client.delete(`${API}/admin/assets/${assetId}`).expect(204);
    expect(await find(assetId)).toBeUndefined();
    await h.client().get(asset.path).expect(404);
  });

  it('AC2: a wrong format, whatever its name, and a too large file are refused', async () => {
    const cut = glb(50).subarray(0, 40);
    for (const bad of [Buffer.from('không phải mô hình'), Buffer.from('{"a":1}'), cut]) {
      expect((await upload(bad, 'gia-mao.glb').expect(400)).body.code).toBe('FILE_TYPE');
    }
    const res = await upload(glb(20 * 1024 * 1024)).expect(413);
    expect(res.body.message).toContain('20 MB');
  });

  it('criterion 4: a file used by a scene is kept and the scenes are listed', async () => {
    const c = await buildChapter(h, admin, { publish: false });
    const { assetId } = (await load(c.chapterId)).scenes[0]!;
    const res = await editor.client.delete(`${API}/admin/assets/${assetId}`).expect(409);
    expect(res.body).toMatchObject({
      code: 'ASSET_IN_USE',
      details: [{ contentType: 'scene', contentId: c.scenes[0] }],
    });
  });

  it('only files of the upload folder are served', async () => {
    await h.client().get(`${API}/uploads/..%2F..%2Fpackage.json`).expect(404);
    const player = await h.user();
    await player.client.post(`${API}/admin/assets`).query({ name: 'x' }).expect(403);
  });
});

describe('US-41 error log', () => {
  it('AC1, AC4: browser errors are logged and admins can read them', async () => {
    const message = `Không tải được tệp ${randomUUID()}`;
    const report = (body: object) => h.client().post(`${API}/client-errors`).send(body);
    await report({ message, path: '/choi/1' }).expect(204);
    // A reset link holds a secret token, so paths with a query are not accepted.
    await report({ message: 'x', path: '/dat-lai-mat-khau?token=bi-mat' }).expect(400);
    const res = await admin.client.get(`${API}/admin/logs`).expect(200);
    const entry = res.body.find((e: { message: string }) => e.message === message);
    expect(entry).toMatchObject({ source: 'web', path: '/choi/1' });
    expect(Date.now() - Date.parse(entry.time)).toBeLessThan(60_000);
    expect(res.text).not.toContain('bi-mat');
    await editor.client.get(`${API}/admin/logs`).expect(403);
  });
});
