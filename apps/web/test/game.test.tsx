import './navigation';
import type { AnswerResult, ChapterIntro, PlayState, SceneView } from '@su-viet/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, fakeApi, ok } from './fake-api';
import { serverBackend, trialBackend } from '@/components/game/backend';
import { Game } from '@/components/game/game';
import { ReliableSender } from '@/components/game/reliable';
import type { SceneCanvasProps } from '@/components/game/scene-canvas';
import { TrialEnd } from '@/components/game/trial-page';

const source = {
  sourceId: 1,
  title: 'Sách thử',
  author: 'Tác giả',
  year: '1697',
  pageOrUrl: 'https://example.com/sach',
};
const asset = (n: number) => ({
  assetId: n,
  type: 'scene-json' as const,
  path: `/assets/scenes/${n}.json`,
});
const scene = (n: number): SceneView => ({
  sceneId: n,
  chapterId: 1,
  title: `Cảnh ${n}`,
  asset: asset(n),
  sources: [source],
  lines: [
    { lineId: n * 10, speaker: 'Người lính', content: 'Nước đang rút.' },
    { lineId: n * 10 + 1, speaker: null, content: 'Bãi cọc lộ ra.' },
  ],
  choicePoint: {
    choicePointId: n * 100,
    question: 'Làm gì tiếp?',
    options: [
      { optionId: 1, content: 'Phương án một' },
      { optionId: 2, content: 'Phương án hai' },
    ],
  },
  preload: [asset(n)],
});
const intro: ChapterIntro = {
  chapterId: 1,
  title: 'Bạch Đằng 938',
  description: '',
  era: '',
  intro: 'Đoạn mở đầu',
  sources: [source],
  preload: [asset(1), asset(2)],
};
const state = (over: Partial<PlayState> = {}): PlayState => ({
  chapterId: 1,
  status: 'playing',
  atChoicePoint: false,
  contentUpdated: false,
  scene: scene(1),
  ...over,
});
const summary = {
  title: 'Bạch Đằng 938',
  summary: 'Diễn biến thật.',
  sources: [source],
  wrongCount: 2,
  retryCount: 1,
  endings: [{ endingId: 5, title: 'Kết cục A', times: 2 }],
};
const wrong: AnswerResult = {
  correct: false,
  ending: {
    endingId: 5,
    title: 'Kết cục A',
    consequence: 'Hệ quả A',
    explanation: 'Sự thật A',
    sources: [source],
  },
};
const sceneFile = {
  sky: '#ffffff',
  ground: { color: '#ffffff', size: 10 },
  player: {
    model: '/assets/models/a.json',
    start: [0, 0, 0],
    area: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 },
  },
  objects: [],
};
const modelFile = {
  parts: [{ shape: 'box', position: [0, 0, 0], size: [1, 1, 1], color: '#ffffff' }],
};

const routes = {
  'GET /chapters/1': ok(intro),
  'GET /me/progress': ok([]),
  'GET /assets/scenes/1.json': ok(sceneFile),
  'GET /assets/scenes/2.json': ok(sceneFile),
  'GET /assets/models/a.json': ok(modelFile),
  'POST /chapters/1/start': ok(state()),
  'POST /choice-points/100/reach': ok(),
  'POST /choice-points/200/reach': ok(),
  'GET /chapters/1/summary': ok(summary),
};
const playing = {
  ...routes,
  'GET /me/progress': ok([{ chapterId: 1, status: 'playing' }]),
  'POST /chapters/1/continue': ok(state({ atChoicePoint: true })),
};

/** Stands in for the 3D view, which needs a real browser. */
function FakeCanvas({ asset: shown, paused, quality, onReady, onSlow }: SceneCanvasProps) {
  useEffect(onReady, [shown, onReady]);
  return (
    <div
      data-testid="canvas"
      data-paused={paused}
      data-quality={quality}
      data-path={shown.path}
      onClick={onSlow}
    />
  );
}

const onExit = vi.fn();
const show = (over: Partial<Parameters<typeof Game>[0]> = {}) =>
  render(
    <Game
      backend={serverBackend(1, 7)}
      email="an@example.com"
      onExit={onExit}
      Canvas={FakeCanvas}
      checkWebGL={() => true}
      {...over}
    />,
  );
/** Buttons ignore clicks right after they appear; tests wait like a person would. */
const settle = () => act(() => new Promise((r) => setTimeout(r, 420)));
const pick = async (name: string) => {
  const button = await screen.findByRole('button', { name });
  await settle();
  fireEvent.click(button);
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('svh:guide', '1');
  ReliableSender.waits = [30];
});

describe('US-09, US-13 start a chapter', () => {
  it('AC1: intro, first scene, lines in order, then the choice point is saved', async () => {
    const api = fakeApi(routes);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Vào cảnh đầu tiên' }));
    expect(await screen.findByText('Nước đang rút.')).toBeVisible();
    expect(screen.queryByText('Bãi cọc lộ ra.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp' }));
    expect(screen.getByText('Bãi cọc lộ ra.')).toBeVisible();
    expect(api.count('POST /choice-points/100/reach')).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp' }));
    expect(screen.getByText('Làm gì tiếp?')).toBeVisible();
    expect(api.count('POST /choice-points/100/reach')).toBe(1);
  });

  it('AC2: a failed download does not start the chapter and can be retried', async () => {
    const api = fakeApi({ ...routes, 'GET /assets/models/a.json': fail(500, 'x') });
    show();
    expect(await screen.findByText('Không tải được chương')).toBeVisible();
    expect(api.count('POST /chapters/1/start')).toBe(0);
    api.set('GET /assets/models/a.json', ok(modelFile));
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: 'Vào cảnh đầu tiên' })).toBeVisible();
    // US-40: what was already downloaded is used again
    expect(api.count('GET /assets/scenes/1.json')).toBe(1);
  });

  it('US-13 AC2: fast clicks on the last line reach the choice point once and pick nothing', async () => {
    const api = fakeApi(routes);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Vào cảnh đầu tiên' }));
    const next = await screen.findByRole('button', { name: 'Tiếp' });
    for (let i = 0; i < 6; i += 1) fireEvent.click(next);
    const option = await screen.findByRole('button', { name: 'Phương án một' });
    fireEvent.click(option);
    expect(option).toBeEnabled();
    expect(api.count('POST /choice-points/100/reach')).toBe(1);
    expect(api.count('POST /choice-points/100/answer')).toBe(0);
  });

  it('US-13 AC3, AC4: only lines seen before can be skipped', async () => {
    fakeApi(routes);
    const first = show();
    await userEvent.click(await screen.findByRole('button', { name: 'Vào cảnh đầu tiên' }));
    expect(await screen.findByRole('button', { name: 'Tiếp' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Bỏ qua' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp' }));
    first.unmount();
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Vào cảnh đầu tiên' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Bỏ qua' }));
    expect(screen.getByText('Làm gì tiếp?')).toBeVisible();
  });
});

describe('US-10 continue', () => {
  it('AC1: goes straight to the saved choice point', async () => {
    const api = fakeApi(playing);
    show();
    expect(await screen.findByText('Làm gì tiếp?')).toBeVisible();
    expect(api.count('POST /chapters/1/start')).toBe(0);
  });
  it('AC2: a broken save can be played again from the start', async () => {
    const api = fakeApi({
      ...playing,
      'POST /chapters/1/continue': fail(409, 'SAVE_BROKEN', 'Điểm lưu hỏng'),
      'POST /chapters/1/restart': ok({}),
    });
    show();
    expect(await screen.findByText('Điểm lưu bị lỗi')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Chơi lại từ đầu' }));
    api.set('POST /chapters/1/continue', ok(state()));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Chơi lại' }),
    );
    expect(await screen.findByText('Nước đang rút.')).toBeVisible();
  });
  it('AC3: says when the chapter was updated', async () => {
    fakeApi({ ...playing, 'POST /chapters/1/continue': ok(state({ contentUpdated: true })) });
    show();
    expect(await screen.findByText(/Chương đã được cập nhật/)).toBeVisible();
  });
});

describe('US-14 choose', () => {
  it('AC1: a right answer opens the next scene', async () => {
    fakeApi({
      ...playing,
      'POST /choice-points/100/answer': ok({ correct: true, completed: false, nextSceneId: 2 }),
      'GET /scenes/2': ok(scene(2)),
    });
    show();
    await pick('Phương án một');
    expect(await screen.findByRole('heading', { name: 'Cảnh 2' })).toBeVisible();
    expect(screen.getByTestId('canvas')).toHaveAttribute('data-path', '/assets/scenes/2.json');
  });

  it('AC3: clicking again or on another option sends only the first choice', async () => {
    let answer = (_: ReturnType<typeof ok>) => {};
    const api = fakeApi({
      ...playing,
      'POST /choice-points/100/answer': () => new Promise((resolve) => (answer = resolve)),
    });
    show();
    const one = await screen.findByRole('button', { name: 'Phương án một' });
    const two = screen.getByRole('button', { name: 'Phương án hai' });
    await settle();
    fireEvent.click(one);
    fireEvent.click(one);
    fireEvent.click(two);
    await waitFor(() => expect(two).toBeDisabled());
    expect(api.count('POST /choice-points/100/answer')).toBe(1);
    expect(api.calls.at(-1)?.body).toMatchObject({ optionId: 1 });
    act(() => answer(ok(wrong)));
    expect(await screen.findByText('Kết cục A')).toBeVisible();
  });
});

describe('US-15, US-16, US-17 ending and retry', () => {
  const wrongAnswer = { ...playing, 'POST /choice-points/100/answer': ok(wrong) };

  it('shows consequence, explanation and sources that open in a new tab', async () => {
    fakeApi(wrongAnswer);
    show();
    await pick('Phương án hai');
    expect(await screen.findByText('Hệ quả A')).toBeVisible();
    expect(screen.getByText('Sự thật A')).toBeVisible();
    await userEvent.click(screen.getByText(/Xem nguồn tư liệu/));
    const link = screen.getByRole('link', { name: /example\.com\/sach/ });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(screen.getByText('Sách thử')).toBeVisible();
    expect(screen.getByText('Tác giả, 1697')).toBeVisible();
  });

  it('US-15 AC2: when the result cannot be loaded, the player can go back to the choice', async () => {
    const api = fakeApi({ ...playing, 'POST /choice-points/100/answer': fail(500, 'INTERNAL') });
    show();
    await pick('Phương án hai');
    expect(await screen.findByRole('dialog', { name: 'Chưa nhận được kết quả' })).toBeVisible();
    // every attempt was the same request
    const keys = api.calls
      .filter((c) => c.route.endsWith('/answer'))
      .map((c) => (c.body as { requestKey: string }).requestKey);
    expect(keys.length).toBeGreaterThan(1);
    expect(new Set(keys).size).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Quay lại điểm chọn' }));
    expect(await screen.findByRole('button', { name: 'Phương án một' })).toBeEnabled();
  });

  it('US-17 AC1: goes back to the same choice with every option', async () => {
    const api = fakeApi({ ...wrongAnswer, 'POST /choice-points/100/retry': ok() });
    show();
    await pick('Phương án hai');
    await userEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(screen.getByRole('button', { name: 'Phương án một' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Phương án hai' })).toBeEnabled();
    await waitFor(() => expect(api.count('POST /choice-points/100/retry')).toBe(1));
  });

  it('US-17 AC2: offline, it still goes back, and the retry is sent when online again', async () => {
    const api = fakeApi({ ...wrongAnswer, 'POST /choice-points/100/retry': 'offline' });
    show();
    await pick('Phương án hai');
    await userEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(screen.getByRole('button', { name: 'Phương án một' })).toBeEnabled();
    await waitFor(() => expect(api.count('POST /choice-points/100/retry')).toBe(1));
    api.set('POST /choice-points/100/retry', ok());
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(api.count('POST /choice-points/100/retry')).toBe(2));
    await waitFor(() => expect(localStorage.getItem('svh:pending-retries')).toBe('[]'));
  });
});

describe('US-18 finish', () => {
  it('AC1: shows mistakes, endings, the real events and both buttons', async () => {
    fakeApi({
      ...playing,
      'POST /choice-points/100/answer': ok({ correct: true, completed: true }),
    });
    show();
    await pick('Phương án một');
    expect(await screen.findByText(/Số lần chọn sai: 2/)).toBeVisible();
    expect(screen.getByText(/Kết cục A/)).toHaveTextContent('2 lần');
    expect(screen.getByText('Diễn biến thật.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Chơi lại' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Về danh sách chương' }));
    expect(onExit).toHaveBeenCalled();
  });

  it('AC2, US-49: a lost connection is shown and the same answer is sent again', async () => {
    let attempts = 0;
    const api = fakeApi({
      ...playing,
      'POST /choice-points/100/answer': async () => {
        attempts += 1;
        await new Promise((r) => setTimeout(r, 60));
        return attempts < 3 ? 'offline' : ok({ correct: true, completed: true });
      },
    });
    show();
    await pick('Phương án một');
    expect(await screen.findByText(/Mất kết nối mạng/)).toBeVisible();
    expect(await screen.findByText(/Hoàn thành: Bạch Đằng 938/)).toBeVisible();
    expect(screen.queryByText(/Mất kết nối mạng/)).not.toBeInTheDocument();
    const bodies = api.calls.filter((c) => c.route.endsWith('/answer')).map((c) => c.body);
    expect(bodies).toHaveLength(3);
    expect(bodies[2]).toEqual(bodies[0]);
  });
});

describe('US-12, US-20 pause and leave', () => {
  it('pauses the scene, shows the controls and comes back to the same place', async () => {
    fakeApi(playing);
    show();
    await screen.findByText('Làm gì tiếp?');
    await userEvent.click(screen.getByRole('button', { name: 'Tạm dừng' }));
    expect(screen.getByTestId('canvas')).toHaveAttribute('data-paused', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Hướng dẫn' }));
    expect(screen.getByText('Xoay góc nhìn')).toBeVisible();
    expect(screen.getByTestId('canvas')).toHaveAttribute('data-paused', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }));
    expect(screen.getByTestId('canvas')).toHaveAttribute('data-paused', 'false');
    expect(screen.getByText('Làm gì tiếp?')).toBeVisible();
  });

  it('shows the controls the first time a person plays', async () => {
    localStorage.clear();
    fakeApi(playing);
    show();
    expect(await screen.findByRole('dialog', { name: 'Cách điều khiển' })).toBeVisible();
  });

  it('US-20 AC1: exit goes back to the chapter list', async () => {
    fakeApi(playing);
    show();
    await screen.findByText('Làm gì tiếp?');
    await userEvent.click(screen.getByRole('button', { name: 'Tạm dừng' }));
    await userEvent.click(screen.getByRole('button', { name: 'Thoát về danh sách chương' }));
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('US-20 AC4: the Back button asks first', async () => {
    fakeApi(playing);
    show();
    await screen.findByText('Làm gì tiếp?');
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')));
    await userEvent.click(await screen.findByRole('button', { name: 'Ở lại chơi' }));
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByText('Làm gì tiếp?')).toBeVisible();
  });
});

describe('US-37 saving', () => {
  it('AC2: tells the player and tries again when the save point cannot be saved', async () => {
    let attempts = 0;
    fakeApi({
      ...routes,
      'POST /choice-points/100/reach': async () => {
        attempts += 1;
        await new Promise((r) => setTimeout(r, 60));
        return attempts < 3 ? 'offline' : ok();
      },
    });
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Vào cảnh đầu tiên' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Tiếp' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tiếp' }));
    expect(await screen.findByText(/Chưa lưu được: điểm lưu/)).toBeVisible();
    await waitFor(() => expect(screen.queryByText(/Chưa lưu được/)).not.toBeInTheDocument());
    expect(attempts).toBe(3);
  });

  it('AC4: an outdated tab is told and loads the newest progress', async () => {
    const api = fakeApi({
      ...playing,
      'POST /choice-points/100/answer': fail(409, 'PROGRESS_CHANGED'),
    });
    show();
    await pick('Phương án một');
    expect(await screen.findByText('Tiến trình đã thay đổi')).toBeVisible();
    api.set('POST /chapters/1/continue', ok(state({ scene: scene(2), atChoicePoint: true })));
    await userEvent.click(screen.getByRole('button', { name: 'Tải tiến trình mới nhất' }));
    expect(await screen.findByRole('heading', { name: 'Cảnh 2' })).toBeVisible();
  });
});

describe('US-50 session expired while playing', () => {
  it('logs in again on the spot and sends the pending choice', async () => {
    const api = fakeApi({
      ...playing,
      'POST /choice-points/100/answer': fail(401, 'UNAUTHENTICATED'),
      'POST /auth/login': ok({
        userId: 7,
        displayName: 'An',
        email: 'an@example.com',
        role: 'player',
      }),
    });
    show();
    await pick('Phương án hai');
    const dialog = await screen.findByRole('dialog', { name: 'Phiên đăng nhập đã hết hạn' });
    api.set('POST /choice-points/100/answer', ok(wrong));
    await userEvent.type(within(dialog).getByLabelText('Mật khẩu'), 'mat-khau-dung');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Kết cục A')).toBeVisible();
  });

  it('AC2: a wrong password shows an error and keeps the position', async () => {
    fakeApi({
      ...playing,
      'POST /choice-points/100/answer': fail(401, 'UNAUTHENTICATED'),
      'POST /auth/login': fail(401, 'LOGIN_FAILED', 'Email hoặc mật khẩu không đúng.'),
    });
    show();
    await pick('Phương án hai');
    const dialog = await screen.findByRole('dialog', { name: 'Phiên đăng nhập đã hết hạn' });
    await userEvent.type(within(dialog).getByLabelText('Mật khẩu'), 'mat-khau-sai');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('không đúng');
    expect(screen.getByText('Làm gì tiếp?')).toBeInTheDocument();
  });
});

describe('US-48 no 3D support, US-03 AC7 unknown chapter', () => {
  it('AC2: explains why and what to do, without calling the server', async () => {
    const api = fakeApi({});
    show({ checkWebGL: () => false });
    expect(await screen.findByText(/không hỗ trợ hoặc đang tắt/)).toBeVisible();
    expect(screen.getByText(/Tăng tốc phần cứng/)).toBeVisible();
    expect(api.calls).toHaveLength(0);
  });
  it('says when the chapter does not exist or is closed', async () => {
    fakeApi({ ...routes, 'GET /chapters/1': fail(404, 'CHAPTER_NOT_FOUND') });
    show();
    expect(await screen.findByText('Chương không khả dụng')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Về danh sách chương' }));
    expect(onExit).toHaveBeenCalled();
  });
});

describe('US-05 guest trial', () => {
  const trial = {
    'GET /trial': ok({ chapter: intro, scene: scene(1) }),
    'GET /assets/scenes/1.json': ok(sceneFile),
    'GET /assets/scenes/2.json': ok(sceneFile),
    'GET /assets/models/a.json': ok(modelFile),
  };

  it('AC1, AC2: one scene, an invitation to sign up, and nothing saved', async () => {
    const api = fakeApi({ ...trial, 'POST /trial/answer': ok(wrong) });
    show({ backend: trialBackend(), trialEnd: <TrialEnd onExit={onExit} /> });
    await userEvent.click(await screen.findByRole('button', { name: 'Vào cảnh đầu tiên' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Tiếp' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Tiếp' }));
    await pick('Phương án hai');
    await userEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    api.set('POST /trial/answer', ok({ correct: true }));
    await pick('Phương án một');
    expect(await screen.findByRole('link', { name: 'Đăng ký để chơi tiếp' })).toHaveAttribute(
      'href',
      '/dang-ky',
    );
    const sent = api.calls.filter((c) => !c.route.startsWith('GET')).map((c) => c.route);
    expect(sent).toEqual(['POST /trial/answer', 'POST /trial/answer']);
  });
});

describe('US-46 report a mistake', () => {
  it('AC1: sends the type, the description and the scene', async () => {
    const api = fakeApi({ ...playing, 'POST /feedbacks': ok() });
    show();
    await screen.findByText('Làm gì tiếp?');
    await userEvent.click(screen.getByRole('button', { name: 'Báo lỗi' }));
    expect(screen.getByTestId('canvas')).toHaveAttribute('data-paused', 'true');
    await userEvent.selectOptions(screen.getByLabelText('Loại lỗi'), 'Lỗi hiển thị');
    await userEvent.type(screen.getByLabelText('Mô tả'), 'Thuyền bị mất');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi phản hồi' }));
    expect(await screen.findByText(/Đã gửi phản hồi/)).toBeVisible();
    expect(api.calls.at(-1)?.body).toEqual({
      type: 'display',
      message: 'Thuyền bị mất',
      sceneId: 1,
    });
  });

  it('AC1: on the ending screen the ending is attached; AC2: an empty text is not sent', async () => {
    const api = fakeApi({
      ...playing,
      'POST /choice-points/100/answer': ok(wrong),
      'POST /feedbacks': ok(),
    });
    show();
    await pick('Phương án hai');
    await screen.findByText('Kết cục A');
    await userEvent.click(screen.getByRole('button', { name: 'Báo lỗi' }));
    await userEvent.click(screen.getByRole('button', { name: 'Gửi phản hồi' }));
    expect(screen.getByLabelText('Mô tả')).toBeInvalid();
    expect(api.count('POST /feedbacks')).toBe(0);
    await userEvent.type(screen.getByLabelText('Mô tả'), 'Sai năm');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi phản hồi' }));
    await waitFor(() => expect(api.count('POST /feedbacks')).toBe(1));
    expect(api.calls.at(-1)?.body).toEqual({ type: 'history', message: 'Sai năm', endingId: 5 });
  });
});

describe('US-43 introduction', () => {
  it('AC2: a chapter without an introduction goes straight to its first scene', async () => {
    fakeApi({ ...routes, 'GET /chapters/1': ok({ ...intro, intro: null }) });
    show();
    expect(await screen.findByText('Nước đang rút.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Vào cảnh đầu tiên' })).not.toBeInTheDocument();
  });
});

describe('US-21 settings', () => {
  const openSettings = async () => {
    await screen.findByText('Làm gì tiếp?');
    await userEvent.click(screen.getByRole('button', { name: 'Tạm dừng' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
  };

  it('AC1: changes apply at once and are still there next time', async () => {
    fakeApi(playing);
    const first = show();
    await openSettings();
    await userEvent.click(screen.getByLabelText('Tắt tiếng'));
    fireEvent.change(screen.getByLabelText(/^Âm lượng/), { target: { value: '20' } });
    await userEvent.selectOptions(screen.getByLabelText('Chất lượng đồ họa'), 'Thấp');
    expect(screen.getByTestId('canvas')).toHaveAttribute('data-quality', 'low');
    first.unmount();
    show();
    await openSettings();
    expect(screen.getByLabelText('Tắt tiếng')).toBeChecked();
    expect(screen.getByLabelText('Âm lượng: 20')).toBeVisible();
    expect(screen.getByLabelText('Chất lượng đồ họa')).toHaveValue('low');
  });

  it('AC2: when the browser cannot remember them, they still apply and the player is told', async () => {
    fakeApi(playing);
    show();
    await openSettings();
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await userEvent.selectOptions(screen.getByLabelText('Chất lượng đồ họa'), 'Thấp');
    blocked.mockRestore();
    expect(screen.getByRole('alert')).toHaveTextContent('chưa lưu lại được');
    expect(screen.getByTestId('canvas')).toHaveAttribute('data-quality', 'low');
  });

  it('AC3: offers lower graphics when the picture is slow', async () => {
    fakeApi(playing);
    show();
    await screen.findByText('Làm gì tiếp?');
    await userEvent.click(screen.getByTestId('canvas')); // stands for "slow"
    await userEvent.click(await screen.findByRole('button', { name: 'Giảm đồ họa' }));
    expect(screen.getByTestId('canvas')).toHaveAttribute('data-quality', 'low');
    await userEvent.click(screen.getByTestId('canvas'));
    expect(screen.queryByText('Hình đang bị chậm')).not.toBeInTheDocument();
  });

  it('AC4: does not ask again in this session after a refusal', async () => {
    fakeApi(playing);
    show();
    await screen.findByText('Làm gì tiếp?');
    await userEvent.click(screen.getByTestId('canvas'));
    await userEvent.click(await screen.findByRole('button', { name: 'Giữ nguyên' }));
    await userEvent.click(screen.getByTestId('canvas'));
    expect(screen.queryByText('Hình đang bị chậm')).not.toBeInTheDocument();
    expect(screen.getByTestId('canvas')).not.toHaveAttribute('data-quality', 'low');
  });
});
