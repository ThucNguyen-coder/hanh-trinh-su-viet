import './navigation';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, fakeApi, ok } from './fake-api';
import { EndingCollection } from '@/components/site/ending-collection';
import { ForgotPassword, ResetPassword } from '@/components/site/password-reset';
import { Profile } from '@/components/site/profile';
import { PublicSources } from '@/components/site/public-sources';
import { SessionProvider } from '@/components/site/session';

const player = { userId: 7, displayName: 'An', email: 'an@example.com', role: 'player' };
const me = { 'GET /me': ok(player) };
const show = (page: React.ReactNode) => render(<SessionProvider>{page}</SessionProvider>);
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const type = async (label: string, text: string) =>
  userEvent.type(await screen.findByLabelText(label), text);

beforeEach(() => vi.clearAllMocks());

describe('US-04 forgotten password', () => {
  it('AC3: shows the same general message whatever the email', async () => {
    fakeApi({ 'POST /auth/forgot-password': ok() });
    render(<ForgotPassword />);
    await type('Email đã đăng ký', 'khong-co@example.com');
    await click('Gửi liên kết đặt lại mật khẩu');
    expect(await screen.findByRole('status')).toHaveTextContent('Nếu email này có tài khoản');
  });

  it('asks again when the two passwords differ', async () => {
    const api = fakeApi({
      'POST /auth/check-reset-token': ok(),
      'POST /auth/reset-password': ok(),
    });
    render(<ResetPassword token={'a'.repeat(64)} />);
    await type('Mật khẩu mới', 'mat-khau-moi');
    await type('Nhập lại mật khẩu mới', 'khac-nhau');
    await click('Đổi mật khẩu');
    expect(screen.getByText('Hai lần nhập chưa giống nhau')).toBeVisible();
    expect(api.count('POST /auth/reset-password')).toBe(0);
  });

  it('AC1: a valid link changes the password', async () => {
    const api = fakeApi({
      'POST /auth/check-reset-token': ok(),
      'POST /auth/reset-password': ok(),
    });
    const token = 'a'.repeat(64);
    render(<ResetPassword token={token} />);
    await type('Mật khẩu mới', 'mat-khau-moi');
    await type('Nhập lại mật khẩu mới', 'mat-khau-moi');
    await click('Đổi mật khẩu');
    expect(await screen.findByRole('status')).toHaveTextContent('Đã đổi mật khẩu');
    expect(api.calls.at(-1)?.body).toEqual({ token, password: 'mat-khau-moi' });
  });

  it('AC2: a dead link says so at once and offers a new one', async () => {
    fakeApi({ 'POST /auth/check-reset-token': fail(400, 'TOKEN_INVALID') });
    render(<ResetPassword token={'a'.repeat(64)} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('không còn hiệu lực');
    expect(screen.getByRole('link', { name: 'Yêu cầu liên kết mới' })).toHaveAttribute(
      'href',
      '/quen-mat-khau',
    );
  });
});

describe('US-07 profile', () => {
  it('AC1: shows the email and saves a new name', async () => {
    const api = fakeApi({ ...me, 'PATCH /me': ok({ ...player, displayName: 'Bình' }) });
    show(<Profile />);
    expect(await screen.findByText('an@example.com')).toBeVisible();
    await userEvent.clear(screen.getByLabelText('Tên hiển thị'));
    await type('Tên hiển thị', 'Bình');
    await click('Lưu tên');
    expect(await screen.findByRole('status')).toHaveTextContent('Đã đổi tên hiển thị');
    expect(api.calls.at(-1)?.body).toEqual({ displayName: 'Bình' });
  });

  it('AC1: confirms a changed password', async () => {
    fakeApi({ ...me, 'POST /me/password': ok() });
    show(<Profile />);
    await type('Mật khẩu hiện tại', 'mat-khau-cu');
    await type('Mật khẩu mới', 'mat-khau-moi');
    await click('Đổi mật khẩu');
    expect(await screen.findByRole('status')).toHaveTextContent('Đã đổi mật khẩu');
    expect(screen.getByLabelText('Mật khẩu hiện tại')).toHaveValue('');
  });

  it('AC2: a wrong current password or a short new one is shown at its field', async () => {
    const api = fakeApi({
      ...me,
      'POST /me/password': fail(400, 'WRONG_PASSWORD', 'Sai', {
        fields: { currentPassword: 'Mật khẩu hiện tại không đúng.' },
      }),
    });
    show(<Profile />);
    await type('Mật khẩu hiện tại', 'sai-roi');
    await type('Mật khẩu mới', '1234567');
    await click('Đổi mật khẩu');
    expect(screen.getByLabelText('Mật khẩu mới')).toBeInvalid();
    expect(api.count('POST /me/password')).toBe(0);
    await type('Mật khẩu mới', '89');
    await click('Đổi mật khẩu');
    expect(await screen.findByText('Mật khẩu hiện tại không đúng.')).toBeVisible();
  });
});

describe('US-47 delete account', () => {
  it('AC2: warns, needs the right password and keeps the account otherwise', async () => {
    const api = fakeApi({
      ...me,
      'DELETE /me': fail(400, 'WRONG_PASSWORD', 'Sai', {
        fields: { password: 'Mật khẩu hiện tại không đúng.' },
      }),
    });
    show(<Profile />);
    await click('Xóa tài khoản');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('không khôi phục được');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Xóa vĩnh viễn' }));
    expect(api.count('DELETE /me')).toBe(0);
    await type('Nhập mật khẩu để xác nhận', 'sai-roi');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Xóa vĩnh viễn' }));
    expect(await screen.findByText('Mật khẩu hiện tại không đúng.')).toBeVisible();
  });
});

describe('US-19 collection of endings', () => {
  const list = ok([
    { chapterId: 1, title: 'Bạch Đằng', endings: [{ endingId: 5, title: 'Kết cục A' }, null] },
  ]);

  it('AC1: a met ending can be read again with its sources', async () => {
    fakeApi({
      ...me,
      'GET /me/endings': list,
      'GET /me/endings/5': ok({
        endingId: 5,
        title: 'Kết cục A',
        consequence: 'Hệ quả A',
        explanation: 'Sự thật A',
        sources: [{ sourceId: 1, title: 'Sách', author: null, year: null, pageOrUrl: 'tr. 2' }],
      }),
    });
    show(<EndingCollection />);
    await click('Kết cục A');
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Sự thật A');
    expect(dialog).toHaveTextContent('Sách');
  });

  it('AC2: a locked ending does nothing and says nothing', async () => {
    const api = fakeApi({ ...me, 'GET /me/endings': list });
    show(<EndingCollection />);
    await userEvent.click(await screen.findByText('Kết cục chưa mở'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Đã mở 1/2 kết cục.')).toBeVisible();
    await waitFor(() => expect(api.calls).toHaveLength(2));
  });
});

describe('US-63 public sources', () => {
  it('AC2: says there is no source yet', async () => {
    fakeApi({ 'GET /sources': ok([]) });
    render(<PublicSources />);
    expect(await screen.findByText(/Chưa có nguồn/)).toBeVisible();
  });
});
