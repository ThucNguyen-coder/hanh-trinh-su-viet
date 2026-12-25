import { describe, expect, it } from 'vitest';
import {
  choicePointSchema,
  endingSchema,
  loginSchema,
  registerFormSchema,
  registerSchema,
  userUpdateSchema,
} from './index.js';

const valid = {
  displayName: 'Nguyễn Văn Á',
  email: 'a@example.com',
  password: 'matkhau1',
  passwordConfirm: 'matkhau1',
  consent: true,
};
const wrongFields = (result: { error?: { issues: { path: PropertyKey[] }[] } }) =>
  [...new Set(result.error?.issues.map((i) => i.path.join('.')))].sort();

describe('US-02 registration form', () => {
  it('AC1: accepts valid data and normalises the email', () => {
    const data = registerFormSchema.parse({ ...valid, email: '  A@Example.COM ' });
    expect(data.email).toBe('a@example.com');
  });

  it('AC2: names the exact field that is wrong', () => {
    expect(wrongFields(registerFormSchema.safeParse({ ...valid, email: 'abc' }))).toEqual([
      'email',
    ]);
    expect(
      wrongFields(
        registerFormSchema.safeParse({ ...valid, password: '1234567', passwordConfirm: '1234567' }),
      ),
    ).toEqual(['password']);
    expect(
      wrongFields(registerFormSchema.safeParse({ ...valid, passwordConfirm: 'khac1234' })),
    ).toEqual(['passwordConfirm']);
  });

  it('AC2: reports all mistakes at once', () => {
    const result = registerFormSchema.safeParse({
      displayName: ' ',
      email: 'x',
      password: '1',
      passwordConfirm: '2',
      consent: true,
    });
    expect(wrongFields(result)).toEqual(['displayName', 'email', 'password', 'passwordConfirm']);
  });

  it('AC4: requires consent', () => {
    expect(wrongFields(registerFormSchema.safeParse({ ...valid, consent: false }))).toEqual([
      'consent',
    ]);
  });

  it('refuses passwords longer than bcrypt can hash (72 bytes)', () => {
    expect(registerSchema.safeParse({ ...valid, password: 'ạ'.repeat(24) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, password: 'ạ'.repeat(25) }).success).toBe(false);
  });

  it('login does not apply the length rule, so it cannot hint at the password', () => {
    expect(loginSchema.safeParse({ email: 'a@example.com', password: '1' }).success).toBe(true);
  });
});

describe('US-25 choice point', () => {
  const right = { content: 'Đúng', isCorrect: true, target: { type: 'end' } };
  const wrong = { content: 'Sai', isCorrect: false, target: { type: 'ending', endingId: 1 } };
  const check = (options: unknown[]) =>
    choicePointSchema.safeParse({ question: 'Làm gì?', options });

  it('AC1: accepts two options with a right one and targets', () => {
    expect(check([right, wrong]).success).toBe(true);
  });

  it.each([
    ['only one option', [right]],
    ['no right option', [wrong, wrong]],
    ['an option without a target', [right, { content: 'Sai', isCorrect: false }]],
    ['a wrong option leading to a scene', [right, { ...wrong, target: { type: 'end' } }]],
    ['a right option leading to an ending', [{ ...right, target: wrong.target }, wrong]],
  ])('AC2: rejects %s', (_name, options) => {
    expect(check(options).success).toBe(false);
  });
});

describe('other content rules', () => {
  it('US-26 AC2: an ending needs an explanation', () => {
    const result = endingSchema.safeParse({ title: 'a', consequence: 'b', explanation: '  ' });
    expect(wrongFields(result)).toEqual(['explanation']);
  });

  it('US-33: only known roles are accepted', () => {
    expect(userUpdateSchema.safeParse({ role: 'editor' }).success).toBe(true);
    expect(userUpdateSchema.safeParse({ role: 'superuser' }).success).toBe(false);
    expect(userUpdateSchema.safeParse({}).success).toBe(false);
  });
});
