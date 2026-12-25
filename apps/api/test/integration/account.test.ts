import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API, buildChapter, Harness, PASSWORD, type TestUser } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await Harness.start();
});
afterAll(() => h?.stop());

const NEW_PASSWORD = 'mat-khau-moi-2';
const login = (email: string, password: string) =>
  h.client().post(`${API}/auth/login`).send({ email, password });
const forgot = async (email: string) => {
  const res = await h.client().post(`${API}/auth/forgot-password`).send({ email });
  await h.mailIdle();
  return res;
};
const reset = (token: string, password = NEW_PASSWORD) =>
  h.client().post(`${API}/auth/reset-password`).send({ token, password });

describe('US-04 forgotten password', () => {
  it('AC1: the emailed link sets a new password and signs out every device', async () => {
    const user = await h.user();
    await forgot(user.email);
    const token = h.tokenFor(user.email);
    await h.client().post(`${API}/auth/check-reset-token`).send({ token }).expect(204);
    await reset(token).expect(204);
    await login(user.email, NEW_PASSWORD).expect(200);
    await login(user.email, PASSWORD).expect(401);
    await user.client.get(`${API}/me`).expect(401);
  });

  it('AC2: a used, expired or replaced link is refused', async () => {
    const user = await h.user();
    await forgot(user.email);
    const replaced = h.tokenFor(user.email);
    await forgot(user.email);
    const used = h.tokenFor(user.email);
    expect((await reset(replaced).expect(400)).body.code).toBe('TOKEN_INVALID');
    await reset(used).expect(204);
    await reset(used, 'mat-khau-khac-3').expect(400);

    await forgot(user.email);
    const expired = h.tokenFor(user.email);
    await h.rows(
      'UPDATE dbo.EmailTokens SET ExpiresAt = DATEADD(MINUTE, -1, SYSUTCDATETIME()) WHERE UserId = @id',
      { id: user.userId },
    );
    await h.client().post(`${API}/auth/check-reset-token`).send({ token: expired }).expect(400);
    await reset(expired).expect(400);
    await login(user.email, NEW_PASSWORD).expect(200);
  });

  it('AC3: an unknown email gets exactly the same answer and no email', async () => {
    const [known, unknown] = [(await h.user()).email, h.email()];
    const [a, b] = [await forgot(known), await forgot(unknown)];
    expect([b.status, b.text]).toEqual([a.status, a.text]);
    expect(h.mailsTo(unknown)).toEqual([]);
  });

  it('a short password is refused and the link stays usable', async () => {
    const { email } = await h.user();
    await forgot(email);
    const token = h.tokenFor(email);
    expect((await reset(token, '1234567').expect(400)).body.fields).toHaveProperty('password');
    await reset(token).expect(204);
  });

  it('a verification link cannot be used to reset a password', async () => {
    const email = h.email();
    await h
      .client()
      .post(`${API}/auth/register`)
      .send({ displayName: 'Thử', email, password: PASSWORD, consent: true })
      .expect(201);
    await reset(h.tokenFor(email)).expect(400);
  });
});

describe('US-07 profile', () => {
  it('AC1: a new display name is visible at once', async () => {
    const user = await h.user();
    await user.client.patch(`${API}/me`).send({ displayName: 'Lê Thị Đổi' }).expect(200);
    const me = await user.client.get(`${API}/me`).expect(200);
    expect(me.body).toMatchObject({ displayName: 'Lê Thị Đổi', email: user.email });
    await user.client.patch(`${API}/me`).send({ displayName: ' ' }).expect(400);
  });

  it('AC1: changing the password keeps this device and signs out the others', async () => {
    const user = await h.user();
    const other = h.client();
    await other.post(`${API}/auth/login`).send({ email: user.email, password: PASSWORD });
    await user.client
      .post(`${API}/me/password`)
      .send({ currentPassword: PASSWORD, password: NEW_PASSWORD })
      .expect(204);
    await user.client.get(`${API}/me`).expect(200);
    await other.get(`${API}/me`).expect(401);
    await login(user.email, NEW_PASSWORD).expect(200);
  });

  it.each([
    ['a wrong current password', { currentPassword: 'sai-roi-nhe', password: NEW_PASSWORD }],
    ['a short new password', { currentPassword: PASSWORD, password: '1234567' }],
  ])('AC2: %s is refused and nothing changes', async (_, body) => {
    const user = await h.user();
    const res = await user.client.post(`${API}/me/password`).send(body).expect(400);
    expect(Object.keys(res.body.fields)).toHaveLength(1);
    await login(user.email, PASSWORD).expect(200);
  });
});

describe('US-47 delete account', () => {
  const played = async (): Promise<TestUser> => {
    const chapter = await buildChapter(h, await h.user('admin'));
    const user = await h.user();
    await user.client.post(`${API}/chapters/${chapter.chapterId}/start`).expect(200);
    await user.client
      .post(`${API}/choice-points/${chapter.points[0]}/answer`)
      .send({ optionId: chapter.wrong[0], requestKey: crypto.randomUUID() })
      .expect(200);
    await user.client
      .post(`${API}/feedbacks`)
      .send({ type: 'other', message: 'Góp ý', sceneId: chapter.scenes[0] })
      .expect(204);
    return user;
  };

  it('AC1: removes the person; choices and feedback stay without a name', async () => {
    const user = await played();
    const [log] = await h.rows<{ LogId: string }>(
      'SELECT LogId FROM dbo.ChoiceLogs WHERE UserId = @id',
      { id: user.userId },
    );
    await user.client.delete(`${API}/me`).send({ password: PASSWORD }).expect(204);

    await user.client.get(`${API}/me`).expect(401);
    await login(user.email, PASSWORD).expect(401);
    for (const table of [
      'Users',
      'Sessions',
      'EmailTokens',
      'Progress',
      'ChoiceLogs',
      'Feedbacks',
    ]) {
      const rows = await h.rows(`SELECT 1 AS x FROM dbo.${table} WHERE UserId = @id`, {
        id: user.userId,
      });
      expect(rows, table).toEqual([]);
    }
    const kept = await h.rows<{ UserId: number | null }>(
      'SELECT UserId FROM dbo.ChoiceLogs WHERE LogId = @log',
      { log: log!.LogId },
    );
    expect(kept).toEqual([{ UserId: null }]);
  });

  it('AC2: a wrong password deletes nothing', async () => {
    const user = await played();
    const res = await user.client.delete(`${API}/me`).send({ password: 'sai-roi' }).expect(400);
    expect(res.body.code).toBe('WRONG_PASSWORD');
    await user.client.get(`${API}/me/progress`).expect(200);
    await login(user.email, PASSWORD).expect(200);
  });
});
