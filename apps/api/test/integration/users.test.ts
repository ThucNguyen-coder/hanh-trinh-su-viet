import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API, Harness, PASSWORD, type TestUser } from './harness.js';

let h: Harness;
let admin: TestUser;
beforeAll(async () => {
  h = await Harness.start();
  admin = await h.user('admin');
});
afterAll(() => h?.stop());

const patch = (user: TestUser, id: number, body: object) =>
  user.client.patch(`${API}/admin/users/${id}`).send(body);

describe('US-32 manage users', () => {
  it('AC1: finds a user by name or email, without exposing the password', async () => {
    const user = await h.user('player', 'Trần Thị Tìm Kiếm 100%');
    for (const search of [user.email.slice(0, 20), 'tìm kiếm 100%']) {
      const res = await admin.client.get(`${API}/admin/users`).query({ search }).expect(200);
      expect(res.body.users).toHaveLength(1);
      expect(res.body.users[0]).toMatchObject({ userId: user.userId, isLocked: false });
      expect(res.text).not.toMatch(/password|\$2[aby]\$/i);
    }
  });

  it('AC1: locking works at once, also for someone already signed in; unlocking restores login', async () => {
    const user = await h.user();
    await patch(admin, user.userId, { isLocked: true }).expect(200);
    await user.client.get(`${API}/me`).expect(401);
    const login = () =>
      user.client.post(`${API}/auth/login`).send({ email: user.email, password: PASSWORD });
    expect((await login()).body.code).toBe('ACCOUNT_LOCKED');
    await patch(admin, user.userId, { isLocked: false }).expect(200);
    expect((await login()).status).toBe(200);
  });

  it('AC2: an admin cannot lock themselves', async () => {
    const res = await patch(admin, admin.userId, { isLocked: true }).expect(409);
    expect(res.body.code).toBe('CANNOT_LOCK_SELF');
  });
});

describe('US-33 change roles', () => {
  it('AC1: the new role works at once, without signing in again', async () => {
    const user = await h.user();
    await user.client.get(`${API}/admin/chapters`).expect(403);
    await patch(admin, user.userId, { role: 'editor' }).expect(200);
    await user.client.get(`${API}/admin/chapters`).expect(200);
    await patch(admin, user.userId, { role: 'player' }).expect(200);
    await user.client.get(`${API}/admin/chapters`).expect(403);
  });

  it('AC3: only admins may change roles', async () => {
    const [player, editor] = [await h.user(), await h.user('editor')];
    await patch(player, player.userId, { role: 'admin' }).expect(403);
    await patch(editor, editor.userId, { role: 'admin' }).expect(403);
  });

  it('AC2: the last admin cannot be demoted, even when two admins act at the same time', async () => {
    const [a, b] = [await h.user('admin'), await h.user('admin')];
    await h.rows(
      "UPDATE dbo.Users SET Role = 'player' WHERE Role = 'admin' AND UserId NOT IN (@a, @b)",
      {
        a: a.userId,
        b: b.userId,
      },
    );
    const results = await Promise.all([
      patch(a, b.userId, { role: 'player' }),
      patch(b, a.userId, { role: 'player' }),
    ]);
    const admins = await h.rows<{ n: number }>(
      "SELECT COUNT(*) AS n FROM dbo.Users WHERE Role = 'admin' AND IsLocked = 0",
    );
    expect(admins[0]?.n).toBe(1);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);

    const [last, lastId] = results[0]!.status === 200 ? [a, a.userId] : [b, b.userId];
    const res = await patch(last, lastId, { role: 'player' }).expect(409);
    expect(res.body.code).toBe('LAST_ADMIN');
  });
});
