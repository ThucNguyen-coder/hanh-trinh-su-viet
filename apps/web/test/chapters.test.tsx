import { router } from './navigation';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, fakeApi, ok } from './fake-api';
import HomePage from '@/app/(site)/page';
import { Header } from '@/components/site/header';
import { SessionProvider } from '@/components/site/session';

const chapters = [
  {
    chapterId: 1,
    title: 'Bạch Đằng 938',
    era: 'Thế kỷ X',
    visibility: 'open',
    description: 'Mô tả chương',
  },
  { chapterId: 2, title: 'Chương sau', era: 'Thế kỷ XIII', visibility: 'soon', description: null },
];
const player = { userId: 7, displayName: 'An', email: 'an@example.com', role: 'player' };
const guest = { 'GET /me': fail(401, 'UNAUTHENTICATED'), 'GET /chapters': ok(chapters) };
const signedIn = (progress: unknown) => ({
  'GET /me': ok(player),
  'GET /chapters': ok(chapters),
  'GET /me/progress': ok(progress),
});
const show = () =>
  render(
    <SessionProvider>
      <Header />
      <HomePage />
    </SessionProvider>,
  );

beforeEach(() => vi.clearAllMocks());

describe('US-01 home page for guests', () => {
  it('AC1: shows what the game is, the open chapter and locked chapters', async () => {
    fakeApi(guest);
    show();
    expect(await screen.findByText('Bạch Đằng 938')).toBeVisible();
    expect(screen.getByText(/đưa bạn vào một tình huống lịch sử/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Bắt đầu' })).toHaveAttribute('href', '/choi/1');
    expect(within(screen.getByRole('button', { name: /Chương sau/ })).getByText('Sắp ra mắt'));
    expect(screen.getByRole('link', { name: 'Đăng ký' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
  });

  it('AC2: a locked chapter explains itself and does not open the game', async () => {
    fakeApi(guest);
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Chương sau/ }));
    expect(screen.getByRole('dialog', { name: 'Chương này sắp ra mắt' })).toBeVisible();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('US-08 chapter status', () => {
  it.each([
    [[], 'Chưa chơi', 'Bắt đầu'],
    [[{ chapterId: 1, status: 'playing' }], 'Đang chơi', 'Tiếp tục'],
    [[{ chapterId: 1, status: 'completed' }], 'Hoàn thành', 'Xem tổng kết'],
  ])('AC1: %j shows "%s" and the button "%s"', async (progress, status, button) => {
    fakeApi(signedIn(progress));
    show();
    expect(await screen.findByText(status)).toBeVisible();
    expect(screen.getByRole('link', { name: button })).toHaveAttribute('href', '/choi/1');
  });

  it('AC2: shows an error and no status when progress cannot be loaded, then retries', async () => {
    const api = fakeApi({ ...signedIn([]), 'GET /me/progress': fail(500, 'INTERNAL') });
    show();
    expect(await screen.findByText('Không tải được tiến trình của bạn.')).toBeVisible();
    expect(screen.queryByTestId('chapter-status')).not.toBeInTheDocument();
    api.set('GET /me/progress', ok([{ chapterId: 1, status: 'playing' }]));
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Đang chơi')).toBeVisible();
    expect(screen.queryByText('Không tải được tiến trình của bạn.')).not.toBeInTheDocument();
  });
});

describe('US-11 play again', () => {
  const playing = signedIn([{ chapterId: 1, status: 'playing' }]);

  it('AC1: asks first, then resets and opens the game', async () => {
    const api = fakeApi({ ...playing, 'POST /chapters/1/restart': ok({}) });
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Chơi lại' }));
    const dialog = screen.getByRole('dialog', { name: 'Chơi lại từ đầu?' });
    expect(dialog).toHaveTextContent('sẽ được đặt lại');
    expect(api.count('POST /chapters/1/restart')).toBe(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Chơi lại' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/choi/1'));
    expect(api.count('POST /chapters/1/restart')).toBe(1);
  });

  it('AC2: cancel changes nothing', async () => {
    const api = fakeApi(playing);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Chơi lại' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.count('POST /chapters/1/restart')).toBe(0);
  });
});
