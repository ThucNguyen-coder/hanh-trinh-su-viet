import { path, router } from './navigation';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, fakeApi, ok } from './fake-api';
import { Header } from '@/components/site/header';
import { LoginPanel } from '@/components/site/login-panel';
import { RegisterForm } from '@/components/site/register-form';
import { RequireUser, SessionProvider } from '@/components/site/session';
import { VerifyEmail } from '@/components/site/verify-email';
import { safeNext } from '@/lib/utils';

const guest = { 'GET /me': fail(401, 'UNAUTHENTICATED') };
const player = { userId: 7, displayName: 'An', email: 'an@example.com', role: 'player' };
const PASSWORD = 'matkhau-thu-nghiem';

beforeEach(() => vi.clearAllMocks());

async function fillRegister(over: Record<string, string> = {}, consent = true) {
  const values = {
    'Tên hiển thị': 'An',
    Email: 'an@example.com',
    'Mật khẩu': PASSWORD,
    'Nhập lại mật khẩu': PASSWORD,
    ...over,
  };
  for (const [label, value] of Object.entries(values)) {
    await userEvent.type(screen.getByLabelText(label), value);
  }
  if (consent) await userEvent.click(screen.getByRole('checkbox'));
  await userEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
}

describe('US-02 register', () => {
  it('AC1, AC3: sends the form without the repeated password and says to check email', async () => {
    const api = fakeApi({ 'POST /auth/register': { status: 201, body: { emailSent: true } } });
    render(<RegisterForm />);
    await fillRegister();
    expect(await screen.findByRole('status')).toHaveTextContent('an@example.com');
    expect(api.calls[0]?.body).toEqual({
      displayName: 'An',
      email: 'an@example.com',
      password: PASSWORD,
      consent: true,
    });
  });

  it.each([
    ['Email', { Email: 'khong-phai-email' }],
    ['Mật khẩu', { 'Mật khẩu': 'ngan', 'Nhập lại mật khẩu': 'ngan' }],
    ['Nhập lại mật khẩu', { 'Nhập lại mật khẩu': 'khac-hoan-toan' }],
  ])('AC2: marks %s when it is wrong and sends nothing', async (label, over) => {
    const api = fakeApi({});
    render(<RegisterForm />);
    await fillRegister(over);
    expect(screen.getByLabelText(label)).toBeInvalid();
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(/\S/);
    expect(api.calls).toHaveLength(0);
  });

  it('AC2: shows "email already used" at the email field', async () => {
    const message = 'Email này đã được dùng.';
    fakeApi({
      'POST /auth/register': fail(409, 'EMAIL_TAKEN', message, { fields: { email: message } }),
    });
    render(<RegisterForm />);
    await fillRegister();
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeInvalid());
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(message);
  });

  it('AC4: needs consent', async () => {
    const api = fakeApi({});
    render(<RegisterForm />);
    await fillRegister({}, false);
    expect(screen.getByRole('checkbox')).toBeInvalid();
    expect(api.calls).toHaveLength(0);
  });
});

describe('US-03 log in', () => {
  const showLogin = (next = '/') =>
    render(
      <SessionProvider>
        <LoginPanel next={next} />
      </SessionProvider>,
    );
  const login = async () => {
    await userEvent.type(screen.getByLabelText('Email'), 'an@example.com');
    await userEvent.type(screen.getByLabelText('Mật khẩu'), PASSWORD);
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  };

  it('AC1, AC6: goes to the page the person wanted', async () => {
    fakeApi({ ...guest, 'POST /auth/login': ok(player) });
    showLogin('/choi/1');
    await login();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/choi/1'));
  });

  it.each([
    ['AC2', 401, 'LOGIN_FAILED', 'Email hoặc mật khẩu không đúng'],
    ['AC3', 403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa'],
    ['AC8', 429, 'TOO_MANY_ATTEMPTS', 'Bạn cần chờ 15 phút'],
  ])('%s: %i %s shows the message and stays', async (_, status, code, message) => {
    fakeApi({ ...guest, 'POST /auth/login': fail(status, code, message) });
    showLogin();
    await login();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('AC9: an unverified account can ask for the email again', async () => {
    const api = fakeApi({
      ...guest,
      'POST /auth/login': fail(403, 'EMAIL_NOT_VERIFIED', 'Cần xác thực email'),
      'POST /auth/resend-verification': ok(),
    });
    showLogin();
    await login();
    await userEvent.click(await screen.findByRole('button', { name: 'Gửi lại email xác thực' }));
    expect(await screen.findByRole('status')).toHaveTextContent('đã được gửi');
    expect(api.calls.at(-1)?.body).toEqual({ email: 'an@example.com' });
  });

  it.each(['//evil.example', 'https://evil.example', '/\\evil.example', 'javascript:alert(1)'])(
    'never leaves the site after login: %s',
    (next) => expect(safeNext(next)).toBe('/'),
  );
});

describe('US-03 AC4, AC5 private pages', () => {
  const showAdmin = () =>
    render(
      <SessionProvider>
        <RequireUser roles={['editor', 'admin']}>Nội dung quản trị</RequireUser>
      </SessionProvider>,
    );

  it('lets editors in', async () => {
    fakeApi({ 'GET /me': ok({ ...player, role: 'editor' }) });
    showAdmin();
    expect(await screen.findByText('Nội dung quản trị')).toBeVisible();
  });
  it('refuses players', async () => {
    fakeApi({ 'GET /me': ok(player) });
    showAdmin();
    expect(await screen.findByText('Bạn không có quyền mở trang này')).toBeVisible();
    expect(screen.queryByText('Nội dung quản trị')).not.toBeInTheDocument();
  });
  it('sends guests to the login page with the way back', async () => {
    path.current = '/quan-tri/chuong';
    fakeApi(guest);
    showAdmin();
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/dang-nhap?next=%2Fquan-tri%2Fchuong'),
    );
    expect(screen.queryByText('Nội dung quản trị')).not.toBeInTheDocument();
  });
});

describe('US-06 log out', () => {
  it('tells the person when logging out did not work, and stays logged in', async () => {
    fakeApi({ 'GET /me': ok(player), 'POST /auth/logout': 'offline' });
    render(
      <SessionProvider>
        <Header />
      </SessionProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Đăng xuất' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa đăng xuất được');
    expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeVisible();
  });
});

describe('US-68 verify email', () => {
  it('confirms the address after a click', async () => {
    const api = fakeApi({ 'POST /auth/verify-email': ok() });
    render(<VerifyEmail token="abc" />);
    expect(api.calls).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Xác thực email' }));
    expect(await screen.findByText(/đã được xác thực/)).toBeVisible();
  });
  it('offers a new link when the old one is no longer valid', async () => {
    const api = fakeApi({
      'POST /auth/verify-email': fail(400, 'TOKEN_INVALID'),
      'POST /auth/resend-verification': ok(),
    });
    render(<VerifyEmail token="old" />);
    await userEvent.click(screen.getByRole('button', { name: 'Xác thực email' }));
    await userEvent.type(await screen.findByLabelText('Email đã đăng ký'), 'an@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi lại email xác thực' }));
    expect(await screen.findByRole('status')).toHaveTextContent('đã được gửi');
    expect(api.count('POST /auth/resend-verification')).toBe(1);
  });
});
