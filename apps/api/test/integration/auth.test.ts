import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { API, Harness, PASSWORD } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await Harness.start();
});
afterAll(() => h?.stop());

const form = (email: string) => ({
  displayName: 'Nguyễn Văn Á',
  email,
  password: PASSWORD,
  consent: true,
});
const userRow = async (email: string) =>
  (
    await h.rows<{
      Role: string;
      PasswordHash: string;
      DisplayName: string;
      ConsentAt: Date | null;
      IsEmailVerified: boolean;
    }>('SELECT * FROM dbo.Users WHERE Email = @email', { email })
  )[0];

describe('US-02 register', () => {
  it('AC1, AC3: creates a player, stores a bcrypt hash and the time of consent', async () => {
    const email = h.email();
    const res = await h.client().post(`${API}/auth/register`).send(form(email)).expect(201);
    expect(res.body).toEqual({ emailSent: true });
    const row = await userRow(email);
    expect(row).toMatchObject({
      Role: 'player',
      DisplayName: 'Nguyễn Văn Á',
      IsEmailVerified: false,
    });
    expect(row?.PasswordHash).toMatch(/^\$2[aby]\$/);
    expect(row?.PasswordHash).not.toContain(PASSWORD);
    expect(Math.abs(Date.now() - row!.ConsentAt!.getTime())).toBeLessThan(60_000);
  });

  it('AC2: a used email is reported on the email field, even with other letter case', async () => {
    const email = h.email();
    await h.client().post(`${API}/auth/register`).send(form(email)).expect(201);
    const res = await h
      .client()
      .post(`${API}/auth/register`)
      .send(form(email.toUpperCase()))
      .expect(409);
    expect(res.body).toMatchObject({ code: 'EMAIL_TAKEN', fields: { email: expect.any(String) } });
  });

  it('AC2: simultaneous sign-ups create one account', async () => {
    const email = h.email();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => h.client().post(`${API}/auth/register`).send(form(email))),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
  });

  it.each([
    ['email', { email: 'khong-phai-email' }],
    ['password', { password: '1234567' }],
    ['consent', { consent: false }],
    ['displayName', { displayName: '  ' }],
  ])('AC2, AC4: a wrong %s is reported on that field and creates nothing', async (field, bad) => {
    const email = h.email();
    const res = await h
      .client()
      .post(`${API}/auth/register`)
      .send({ ...form(email), ...bad })
      .expect(400);
    expect(Object.keys(res.body.fields)).toEqual([field]);
    expect(await userRow(email)).toBeUndefined();
  });

  it('ignores a role sent by the client', async () => {
    const email = h.email();
    await h
      .client()
      .post(`${API}/auth/register`)
      .send({ ...form(email), role: 'admin' })
      .expect(201);
    expect((await userRow(email))?.Role).toBe('player');
  });
});

describe('US-66 verify email', () => {
  it('AC1: the link in the email verifies the account and allows login', async () => {
    const email = h.email();
    const client = h.client();
    await client.post(`${API}/auth/register`).send(form(email)).expect(201);
    await client
      .post(`${API}/auth/verify-email`)
      .send({ token: h.tokenFor(email) })
      .expect(204);
    await client.post(`${API}/auth/login`).send({ email, password: PASSWORD }).expect(200);
  });

  it('AC2: a used link is refused', async () => {
    const email = h.email();
    const client = h.client();
    await client.post(`${API}/auth/register`).send(form(email)).expect(201);
    const token = h.tokenFor(email);
    await client.post(`${API}/auth/verify-email`).send({ token }).expect(204);
    const res = await client.post(`${API}/auth/verify-email`).send({ token }).expect(400);
    expect(res.body.code).toBe('TOKEN_INVALID');
  });

  it('AC2: an expired link is refused; a new one can be requested and cancels the old', async () => {
    const email = h.email();
    const client = h.client();
    await client.post(`${API}/auth/register`).send(form(email)).expect(201);
    const first = h.tokenFor(email);
    await h.rows(
      `UPDATE t SET ExpiresAt = DATEADD(MINUTE, -1, SYSUTCDATETIME())
       FROM dbo.EmailTokens t JOIN dbo.Users u ON u.UserId = t.UserId WHERE u.Email = @email`,
      { email },
    );
    await client.post(`${API}/auth/verify-email`).send({ token: first }).expect(400);

    await client.post(`${API}/auth/resend-verification`).send({ email }).expect(204);
    await h.mailIdle();
    const second = h.tokenFor(email);
    expect(second).not.toBe(first);
    await client.post(`${API}/auth/verify-email`).send({ token: second }).expect(204);
  });

  it('asking again for an unknown email answers the same and sends nothing', async () => {
    const email = h.email();
    await h.client().post(`${API}/auth/resend-verification`).send({ email }).expect(204);
    await h.mailIdle();
    expect(h.mailsTo(email)).toEqual([]);
  });

  it('the database keeps only a hash of the link', async () => {
    const email = h.email();
    await h.client().post(`${API}/auth/register`).send(form(email)).expect(201);
    const found = await h.rows('SELECT 1 AS x FROM dbo.EmailTokens WHERE TokenHash = @token', {
      token: h.tokenFor(email),
    });
    expect(found).toEqual([]);
  });
});

describe('US-03 login', () => {
  it('AC1: returns the user and an httpOnly cookie, never the hash', async () => {
    const { email } = await h.user();
    const res = await h
      .client()
      .post(`${API}/auth/login`)
      .send({ email, password: PASSWORD })
      .expect(200);
    expect(Object.keys(res.body).sort()).toEqual(['displayName', 'email', 'role', 'userId']);
    expect(res.headers['set-cookie']?.[0]).toMatch(/^svh_session=.*HttpOnly.*SameSite=Lax/i);
  });

  it('AC2: a wrong password and an unknown email get the same answer', async () => {
    const { email } = await h.user();
    const wrong = await h.client().post(`${API}/auth/login`).send({ email, password: 'sai' });
    const unknown = await h
      .client()
      .post(`${API}/auth/login`)
      .send({ email: h.email(), password: 'sai' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.message).toBe('Email hoặc mật khẩu không đúng');
    expect([unknown.status, unknown.body]).toEqual([wrong.status, wrong.body]);
  });

  it('AC3: a locked account is refused with its own message', async () => {
    const { email, userId } = await h.user();
    await h.rows('UPDATE dbo.Users SET IsLocked = 1 WHERE UserId = @userId', { userId });
    const res = await h
      .client()
      .post(`${API}/auth/login`)
      .send({ email, password: PASSWORD })
      .expect(403);
    expect(res.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('AC4, AC5: editors and admins enter the admin area, players and guests do not', async () => {
    const [player, editor, admin] = [await h.user(), await h.user('editor'), await h.user('admin')];
    await editor.client.get(`${API}/admin/chapters`).expect(200);
    await admin.client.get(`${API}/admin/chapters`).expect(200);
    await player.client.get(`${API}/admin/chapters`).expect(403);
    await h.client().get(`${API}/admin/chapters`).expect(401);
  });

  it.each([
    ['a real account', true],
    ['an unknown email', false],
  ])('AC8: after 5 failures even the right password must wait (%s)', async (_name, exists) => {
    const email = exists ? (await h.user()).email : h.email();
    const attempt = (password: string) =>
      h.client().post(`${API}/auth/login`).send({ email, password });
    for (let i = 0; i < 5; i += 1) expect((await attempt('sai')).status).toBe(401);
    const res = await attempt(PASSWORD);
    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/15 phút/);
  });

  it('AC8: the lock ends after the waiting time, and a correct login resets the counter', async () => {
    const { email } = await h.user();
    const attempt = async (password: string) =>
      (await h.client().post(`${API}/auth/login`).send({ email, password })).status;
    for (let i = 0; i < 4; i += 1) await attempt('sai');
    expect(await attempt(PASSWORD)).toBe(200);
    for (let i = 0; i < 4; i += 1) expect(await attempt('sai')).toBe(401);
    expect(await attempt('sai')).toBe(401);
    expect(await attempt(PASSWORD)).toBe(429);
    await h.rows(
      'UPDATE dbo.LoginThrottles SET LockedUntil = DATEADD(SECOND, -1, SYSUTCDATETIME()) WHERE LockedUntil IS NOT NULL',
    );
    expect(await attempt(PASSWORD)).toBe(200);
  });

  it('AC9: an unverified account is refused only when the password is right', async () => {
    const email = h.email();
    await h.client().post(`${API}/auth/register`).send(form(email)).expect(201);
    const right = await h.client().post(`${API}/auth/login`).send({ email, password: PASSWORD });
    expect([right.status, right.body.code]).toEqual([403, 'EMAIL_NOT_VERIFIED']);
    const wrong = await h.client().post(`${API}/auth/login`).send({ email, password: 'sai' });
    expect(wrong.body.code).toBe('LOGIN_FAILED');
  });
});

describe('US-06 logout', () => {
  it('AC1, AC2: the session is cancelled on the server, not only in the browser', async () => {
    const { client, email } = await h.user();
    const login = await client.post(`${API}/auth/login`).send({ email, password: PASSWORD });
    const stolenCookie = login.headers['set-cookie']![0]!.split(';')[0]!;
    await client.post(`${API}/auth/logout`).expect(204);
    await client.get(`${API}/me`).expect(401);
    await h.client().get(`${API}/me`).set('Cookie', stolenCookie).expect(401);
  });

  it('AC2: private answers are never cached by the browser', async () => {
    const { client } = await h.user();
    const res = await client.get(`${API}/me`).expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('US-36 authentication and permissions', () => {
  it('AC1: a valid session is accepted', async () => {
    const { client, userId } = await h.user();
    expect((await client.get(`${API}/me`).expect(200)).body.userId).toBe(userId);
  });

  it('AC2: guests can use public functions', async () => {
    await h.client().get(`${API}/chapters`).expect(200);
    await h.client().get(`${API}/health`).expect(200);
  });

  it.each([
    ['get', '/me'],
    ['get', '/me/progress'],
    ['get', '/chapters/1'],
    ['post', '/chapters/1/start'],
    ['get', '/scenes/1'],
    ['post', '/choice-points/1/answer'],
    ['get', '/admin/sources'],
    ['get', '/admin/users'],
    ['post', '/auth/logout'],
  ] as const)('AC3: %s %s without a session answers 401', async (method, path) => {
    const res = await h.client()[method](`${API}${path}`).expect(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('AC3: a forged or expired session answers 401', async () => {
    await h.client().get(`${API}/me`).set('Cookie', 'svh_session=abc.def.ghi').expect(401);
    const { client, userId } = await h.user();
    await h.rows(
      'UPDATE dbo.Sessions SET ExpiresAt = DATEADD(SECOND, -1, SYSUTCDATETIME()) WHERE UserId = @userId',
      { userId },
    );
    await client.get(`${API}/me`).expect(401);
  });

  it('refuses changes requested from another site', async () => {
    const { client } = await h.user();
    await client.post(`${API}/auth/logout`).set('Origin', 'https://evil.example').expect(403);
    await client.post(`${API}/auth/logout`).set('Origin', 'http://localhost:3000').expect(204);
  });
});
