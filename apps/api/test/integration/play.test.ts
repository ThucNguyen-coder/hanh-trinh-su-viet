import { randomUUID } from 'node:crypto';
import type { SceneView } from '@su-viet/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API, buildChapter, Harness, type BuiltChapter, type TestUser } from './harness.js';

let h: Harness;
let admin: TestUser;
let chapter: BuiltChapter;
beforeAll(async () => {
  h = await Harness.start();
  admin = await h.user('admin');
  chapter = await buildChapter(h, admin);
});
afterAll(() => h?.stop());

const post = (user: TestUser, path: string, body: object = {}) =>
  user.client.post(`${API}${path}`).send(body);
const get = (user: TestUser, path: string) => user.client.get(`${API}${path}`);
const answer = (user: TestUser, point: number, optionId: number, requestKey = randomUUID()) =>
  post(user, `/choice-points/${point}/answer`, { optionId, requestKey });

const started = async (target = chapter) => {
  const user = await h.user();
  await post(user, `/chapters/${target.chapterId}/start`).expect(200);
  return user;
};
const logs = (user: TestUser) =>
  h.rows<{ OptionId: number; IsCorrect: boolean; RunNo: number; RetriedAt: Date | null }>(
    'SELECT * FROM dbo.ChoiceLogs WHERE UserId = @id ORDER BY LogId',
    { id: user.userId },
  );
const progress = async (user: TestUser) =>
  (
    await h.rows<{ SceneId: number; ChoicePointId: number | null; Status: string }>(
      'SELECT SceneId, ChoicePointId, Status FROM dbo.Progress WHERE UserId = @id',
      { id: user.userId },
    )
  )[0];

describe('US-01, US-08 chapter list', () => {
  it('US-01: guests see open and coming-soon chapters; a locked one shows no description', async () => {
    const soon = await buildChapter(h, admin, { publish: false });
    await admin.client
      .put(`${API}/admin/chapters/${soon.chapterId}/visibility`)
      .send({ visibility: 'soon' })
      .expect(204);
    const hidden = await buildChapter(h, admin, { publish: false });
    const list = (await h.client().get(`${API}/chapters`).expect(200)).body as {
      chapterId: number;
    }[];
    const find = (id: number) => list.find((c) => c.chapterId === id);
    expect(find(chapter.chapterId)).toMatchObject({ visibility: 'open', description: 'Mô tả thử' });
    expect(find(soon.chapterId)).toMatchObject({ visibility: 'soon', description: null });
    expect(find(hidden.chapterId)).toBeUndefined();

    const user = await h.user();
    const res = await post(user, `/chapters/${soon.chapterId}/start`).expect(409);
    expect(res.body.code).toBe('CHAPTER_COMING_SOON');
  });

  it('US-08 AC1: progress goes from nothing to playing to completed', async () => {
    const user = await h.user();
    expect((await get(user, '/me/progress')).body).toEqual([]);
    await post(user, `/chapters/${chapter.chapterId}/start`).expect(200);
    expect((await get(user, '/me/progress')).body).toEqual([
      { chapterId: chapter.chapterId, status: 'playing' },
    ]);
    await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    await answer(user, chapter.points[1], chapter.right[1]).expect(200);
    expect((await get(user, '/me/progress')).body).toEqual([
      { chapterId: chapter.chapterId, status: 'completed' },
    ]);
  });
});

describe('US-09 start', () => {
  it('AC1: enters the first scene and marks the chapter as playing', async () => {
    const user = await h.user();
    const res = await post(user, `/chapters/${chapter.chapterId}/start`).expect(200);
    expect(res.body).toMatchObject({ status: 'playing', atChoicePoint: false });
    expect(res.body.scene.sceneId).toBe(chapter.scenes[0]);
  });

  it('AC2: reading the chapter before starting does not change its state', async () => {
    const user = await h.user();
    await get(user, `/chapters/${chapter.chapterId}`).expect(200);
    expect(await progress(user)).toBeUndefined();
  });

  it('starting twice keeps the existing save point', async () => {
    const user = await started();
    await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    const res = await post(user, `/chapters/${chapter.chapterId}/start`).expect(200);
    expect(res.body.scene.sceneId).toBe(chapter.scenes[1]);
  });
});

describe('US-39, US-40 data sent to the player', () => {
  it('AC1: a scene contains the question and options but nothing about answers', async () => {
    const user = await started();
    const res = await get(user, `/scenes/${chapter.scenes[0]}`).expect(200);
    const scene = res.body as SceneView;
    expect(scene.lines.map((l) => l.content)).toEqual([
      'Chú thích mở đầu',
      'Tiếng Việt có dấu: ngự, thuyền, cọc',
    ]);
    expect(scene.lines[0]?.speaker).toBeNull();
    expect(scene.choicePoint.options.map((o) => o.content)).toEqual(['Phương án A', 'Phương án B']);
    scene.choicePoint.options.forEach((o) =>
      expect(Object.keys(o).sort()).toEqual(['content', 'optionId']),
    );
    expect(res.text).not.toMatch(/correct|ending|nextScene|Kết cục|Giải thích/i);
  });

  it('US-40 AC2: the preload list has every asset of the chapter in a neutral order', async () => {
    const user = await started();
    const scene = (await get(user, `/scenes/${chapter.scenes[0]}`)).body as SceneView;
    const ids = scene.preload.map((a) => a.assetId);
    expect(ids).toHaveLength(2);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    scene.preload.forEach((a) =>
      expect(Object.keys(a).sort()).toEqual(['assetId', 'path', 'type']),
    );
  });

  it('US-36 AC4: a scene the player has not reached is refused', async () => {
    const other = await started();
    await answer(other, chapter.points[0], chapter.right[0]).expect(200);
    const user = await started();
    await get(user, `/scenes/${chapter.scenes[1]}`).expect(403);
    await get(other, `/scenes/${chapter.scenes[1]}`).expect(200);
  });

  it('AC2: only the result of the chosen option comes back', async () => {
    const user = await started();
    const res = await answer(user, chapter.points[0], chapter.wrong[0]).expect(200);
    expect(res.body).toEqual({
      correct: false,
      ending: {
        endingId: chapter.endings[0],
        title: 'Kết cục 1',
        consequence: 'Hệ quả của Kết cục 1',
        explanation: 'Giải thích của Kết cục 1',
        sources: [
          {
            sourceId: chapter.sourceId,
            title: 'Tài liệu thử',
            author: 'Tác giả thử',
            year: '2000',
            pageOrUrl: 'https://example.com/tai-lieu',
          },
        ],
      },
    });
  });

  it('AC3: a draft and a missing chapter give the same "not found"', async () => {
    const draft = await buildChapter(h, admin, { publish: false });
    const user = await h.user();
    const a = await get(user, `/chapters/${draft.chapterId}`).expect(404);
    const b = await get(user, '/chapters/999999').expect(404);
    expect(a.body).toEqual(b.body);
    await get(user, `/scenes/${draft.scenes[0]}`).expect(404);
    await answer(user, draft.points[0], draft.right[0]).expect(404);
  });
});

describe('US-14, US-37, US-38 answering and saving', () => {
  it('US-14 AC1: the right option moves to the next scene and is recorded', async () => {
    const user = await started();
    const res = await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    expect(res.body).toEqual({
      correct: true,
      completed: false,
      nextSceneId: chapter.scenes[1],
    });
    expect(await progress(user)).toEqual({
      SceneId: chapter.scenes[1],
      ChoicePointId: null,
      Status: 'playing',
    });
    expect(await logs(user)).toMatchObject([{ OptionId: chapter.right[0], IsCorrect: true }]);
  });

  it('US-37 AC1: reaching a choice point saves it', async () => {
    const user = await started();
    await post(user, `/choice-points/${chapter.points[0]}/reach`).expect(204);
    expect(await progress(user)).toMatchObject({ ChoicePointId: chapter.points[0] });
  });

  it('US-37 AC4: a tab holding old data cannot overwrite newer progress', async () => {
    const user = await started();
    await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    const before = await progress(user);
    const reach = await post(user, `/choice-points/${chapter.points[0]}/reach`).expect(409);
    expect(reach.body.code).toBe('PROGRESS_CHANGED');
    await answer(user, chapter.points[0], chapter.wrong[0]).expect(409);
    expect(await progress(user)).toEqual(before);
    expect(await logs(user)).toHaveLength(1);
  });

  it('US-38 AC2: the same request sent many times at once is recorded once', async () => {
    const user = await started();
    const key = randomUUID();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => answer(user, chapter.points[0], chapter.right[0], key)),
    );
    results.forEach((r) => {
      expect(r.status).toBe(200);
      expect(r.body.nextSceneId).toBe(chapter.scenes[1]);
    });
    expect(await logs(user)).toHaveLength(1);
  });

  it('US-14 AC3: with one request key only the first option counts', async () => {
    const user = await started();
    const key = randomUUID();
    await answer(user, chapter.points[0], chapter.wrong[0], key).expect(200);
    const second = await answer(user, chapter.points[0], chapter.right[0], key).expect(200);
    expect(second.body.correct).toBe(false);
    expect(await logs(user)).toMatchObject([{ OptionId: chapter.wrong[0] }]);
  });

  it('an option of another choice point is refused', async () => {
    const user = await started();
    const res = await answer(user, chapter.points[0], chapter.right[1]).expect(400);
    expect(res.body.code).toBe('OPTION_INVALID');
    expect(await logs(user)).toEqual([]);
  });
});

describe('US-17 retry', () => {
  it('AC1: stays at the same choice point, every option works, each retry is counted once', async () => {
    const user = await started();
    const key = randomUUID();
    await answer(user, chapter.points[0], chapter.wrong[0], key).expect(200);
    const retry = () =>
      post(user, `/choice-points/${chapter.points[0]}/retry`, { requestKey: key });
    await retry().expect(204);
    await retry().expect(204); // resent after a network error (AC2)
    expect(await progress(user)).toMatchObject({
      SceneId: chapter.scenes[0],
      ChoicePointId: chapter.points[0],
    });
    await answer(user, chapter.points[0], chapter.wrong[0]).expect(200);
    await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    const rows = await logs(user);
    expect(rows).toHaveLength(3);
    expect(rows.filter((r) => r.RetriedAt)).toHaveLength(1);
  });

  it("cannot touch another player's answer", async () => {
    const [a, b] = [await started(), await started()];
    const key = randomUUID();
    await answer(a, chapter.points[0], chapter.wrong[0], key).expect(200);
    await post(b, `/choice-points/${chapter.points[0]}/retry`, { requestKey: key }).expect(404);
  });
});

describe('US-10, US-20 continue', () => {
  it('US-10 AC1: another device gets the same scene and choice point', async () => {
    const user = await started();
    await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    await post(user, `/choice-points/${chapter.points[1]}/reach`).expect(204);
    const phone = h.client();
    await phone
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: 'mat-khau-thu-1' })
      .expect(200);
    const res = await phone.post(`${API}/chapters/${chapter.chapterId}/continue`).expect(200);
    expect(res.body).toMatchObject({ atChoicePoint: true, contentUpdated: false });
    expect(res.body.scene.sceneId).toBe(chapter.scenes[1]);
  });

  it('US-20 AC3: loading again creates no extra answer', async () => {
    const user = await started();
    await answer(user, chapter.points[0], chapter.wrong[0]).expect(200);
    await post(user, `/chapters/${chapter.chapterId}/continue`).expect(200);
    await post(user, `/chapters/${chapter.chapterId}/continue`).expect(200);
    expect(await logs(user)).toHaveLength(1);
  });

  it('US-10 AC2: a damaged save is reported and the chapter can be restarted', async () => {
    const user = await started();
    await h.rows('UPDATE dbo.Progress SET SceneId = NULL WHERE UserId = @id', { id: user.userId });
    const res = await post(user, `/chapters/${chapter.chapterId}/continue`).expect(409);
    expect(res.body.code).toBe('SAVE_BROKEN');
    const again = await post(user, `/chapters/${chapter.chapterId}/restart`).expect(200);
    expect(again.body.scene.sceneId).toBe(chapter.scenes[0]);
  });

  it('US-10 AC3: when the saved scene was deleted, goes back to the last valid choice point', async () => {
    const own = await buildChapter(h, admin);
    const user = await started(own);
    await answer(user, own.points[0], own.right[0]).expect(200);
    // The editor removes scene 2 and publishes the shorter chapter.
    await post(admin, `/admin/chapters/${own.chapterId}/unpublish`).expect(204);
    await admin.client
      .put(`${API}/admin/scenes/${own.scenes[0]}/choice-point`)
      .send({
        question: 'Bạn làm gì?',
        options: [
          {
            optionId: own.wrong[0],
            content: 'A',
            isCorrect: false,
            target: { type: 'ending', endingId: own.endings[0] },
          },
          { optionId: own.right[0], content: 'B', isCorrect: true, target: { type: 'end' } },
        ],
      })
      .expect(200);
    await admin.client.delete(`${API}/admin/scenes/${own.scenes[1]}`).expect(204);
    await post(admin, `/admin/chapters/${own.chapterId}/publish`).expect(204);

    const res = await post(user, `/chapters/${own.chapterId}/continue`).expect(200);
    expect(res.body).toMatchObject({ contentUpdated: true, atChoicePoint: true });
    expect(res.body.scene.sceneId).toBe(own.scenes[0]);
  });

  it('US-68 AC6: when the chapter is unpublished, actions stop but progress stays', async () => {
    const own = await buildChapter(h, admin);
    const user = await started(own);
    const before = await progress(user);
    await post(admin, `/admin/chapters/${own.chapterId}/unpublish`).expect(204);
    const res = await answer(user, own.points[0], own.right[0]).expect(404);
    expect(res.body.code).toBe('CHAPTER_NOT_FOUND');
    expect(await progress(user)).toEqual(before);
  });
});

describe('US-11 restart', () => {
  it('AC1: goes back to the first scene and keeps the old answers', async () => {
    const user = await started();
    await answer(user, chapter.points[0], chapter.wrong[0]).expect(200);
    await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    const res = await post(user, `/chapters/${chapter.chapterId}/restart`).expect(200);
    expect(res.body.scene.sceneId).toBe(chapter.scenes[0]);
    expect(res.body.atChoicePoint).toBe(false);
    await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    expect((await logs(user)).map((r) => r.RunNo)).toEqual([1, 1, 2]);
  });
});

describe('US-18 summary', () => {
  it('AC1: counts wrong answers, lists the endings met and tells what really happened', async () => {
    const user = await started();
    const key = randomUUID();
    await answer(user, chapter.points[0], chapter.wrong[0], key).expect(200);
    await post(user, `/choice-points/${chapter.points[0]}/retry`, { requestKey: key }).expect(204);
    await answer(user, chapter.points[0], chapter.right[0]).expect(200);
    const early = await get(user, `/chapters/${chapter.chapterId}/summary`).expect(409);
    expect(early.body.code).toBe('CHAPTER_NOT_COMPLETED');

    const last = await answer(user, chapter.points[1], chapter.right[1]).expect(200);
    expect(last.body).toEqual({ correct: true, completed: true });
    const res = await get(user, `/chapters/${chapter.chapterId}/summary`).expect(200);
    expect(res.body).toMatchObject({
      summary: 'Tóm tắt thử',
      wrongCount: 1,
      retryCount: 1,
      endings: [{ endingId: chapter.endings[0], title: 'Kết cục 1', times: 1 }],
    });
  });
});
