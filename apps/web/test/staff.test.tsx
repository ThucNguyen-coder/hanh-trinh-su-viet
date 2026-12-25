import { router } from './navigation';
import type { AdminChapter, AdminFeedback } from '@su-viet/shared';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, fakeApi, ok } from './fake-api';
import { AssetManager, formatSize } from '@/components/admin/asset-manager';
import { ChapterEditor } from '@/components/admin/chapter-editor';
import { ChapterTable } from '@/components/admin/chapter-table';
import { ErrorLogs } from '@/components/admin/error-logs';
import { FeedbackList } from '@/components/admin/feedback-list';
import { previewBackend } from '@/components/admin/preview';
import { Stats } from '@/components/admin/stats';
import { UserProgress } from '@/components/admin/user-progress';
import { SessionProvider } from '@/components/site/session';

const as = (role: string) => ({
  'GET /me': ok({ userId: 1, displayName: 'Người làm', email: 'a@example.com', role }),
});
const show = (page: React.ReactNode) => render(<SessionProvider>{page}</SessionProvider>);
const button = (name: string) => screen.findByRole('button', { name });
beforeEach(() => vi.clearAllMocks());

const evidence = { sourceIds: [], needsCheck: false };
const option = (optionId: number, over: object) => ({
  optionId,
  content: `Phương án ${optionId}`,
  isCorrect: false,
  nextSceneId: null,
  endingId: null,
  ...evidence,
  ...over,
});
const chapter: AdminChapter = {
  chapterId: 1,
  title: 'Chương thử',
  description: 'Mô tả',
  era: 'Thế kỷ X',
  sortOrder: 1,
  visibility: 'hidden',
  status: 'draft',
  intro: 'Mở đầu',
  summary: 'Tóm tắt',
  startSceneId: 10,
  publishLogs: [],
  sourceIds: [3],
  needsCheck: false,
  scenes: [10, 11].map((sceneId, index) => ({
    sceneId,
    title: `Cảnh ${sceneId}`,
    assetId: 1,
    sortOrder: index + 1,
    ...evidence,
    lines: [{ lineId: sceneId, speaker: null, content: 'Câu một', ...evidence }],
    choicePoint: {
      choicePointId: sceneId * 10,
      question: 'Làm gì?',
      options: [
        option(sceneId * 100, { isCorrect: true, nextSceneId: index ? null : 11 }),
        option(sceneId * 100 + 1, { endingId: 5 }),
      ],
    },
  })),
  endings: [
    { endingId: 5, title: 'Kết cục X', consequence: 'Hệ quả', explanation: 'Vì sao', ...evidence },
  ],
};
const editor = (over: Partial<AdminChapter> = {}) => ({
  'GET /admin/chapters/1': ok({ ...chapter, ...over }),
  'GET /admin/sources': ok([
    { sourceId: 3, title: 'Sách', author: null, year: null, pageOrUrl: 'tr. 1', usageCount: 1 },
  ]),
  'GET /admin/assets': ok([
    { assetId: 1, type: 'scene-json', path: '/assets/a.json', name: 'Bến', sizeBytes: 1 },
  ]),
});

describe('US-29 review flow', () => {
  it('AC1, AC2: an editor can submit but has no publish button', async () => {
    const api = fakeApi({
      ...as('editor'),
      ...editor(),
      'POST /admin/chapters/1/submit': ok(),
    });
    show(<ChapterEditor chapterId={1} />);
    const submit = await button('Gửi duyệt');
    expect(screen.queryByRole('button', { name: 'Xuất bản' })).not.toBeInTheDocument();
    await userEvent.click(submit);
    await waitFor(() => expect(api.count('GET /admin/chapters/1')).toBe(2));
    expect(api.count('POST /admin/chapters/1/submit')).toBe(1);
  });

  it('AC5: an admin gives a reason when sending a chapter back', async () => {
    const api = fakeApi({
      ...as('admin'),
      ...editor({ status: 'pending' }),
      'POST /admin/chapters/1/reject': ok(),
    });
    show(<ChapterEditor chapterId={1} />);
    expect(await button('Duyệt và xuất bản')).toBeEnabled();
    await userEvent.click(await button('Trả lại'));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Trả lại' }));
    expect(screen.getByLabelText('Lý do trả lại')).toBeInvalid();
    await userEvent.type(screen.getByLabelText('Lý do trả lại'), 'Thiếu nguồn');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Trả lại' }));
    await waitFor(() =>
      expect(api.calls.find((c) => c.route.endsWith('/reject'))?.body).toEqual({
        reason: 'Thiếu nguồn',
      }),
    );
  });

  it('AC5: the editor sees the reason', async () => {
    const log = {
      action: 'reject' as const,
      reason: 'Thiếu nguồn cảnh 2',
      userName: 'Quản trị',
      createdAt: '2026-01-01T00:00:00Z',
    };
    fakeApi({ ...as('editor'), ...editor({ publishLogs: [log] }) });
    show(<ChapterEditor chapterId={1} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Lý do: Thiếu nguồn cảnh 2');
  });

  it('criterion 3: the chapter list shows what waits for approval', async () => {
    const row = {
      chapterId: 4,
      title: 'Chương đợi',
      era: 'X',
      sortOrder: 1,
      visibility: 'hidden',
      status: 'pending',
      sceneCount: 1,
    };
    fakeApi({ 'GET /admin/chapters': ok([row]) });
    render(<ChapterTable />);
    expect(await screen.findByRole('heading', { name: 'Chờ duyệt (1)' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Xem Chương đợi' })).toHaveAttribute(
      'href',
      '/quan-tri/chuong/4',
    );
  });
});

describe('US-30 preview', () => {
  it('AC1: plays the draft like the real game without any play request', async () => {
    const api = fakeApi(editor());
    const game = previewBackend(1);
    expect(await game.status()).toBe('none');
    expect(await game.chapter()).toMatchObject({ intro: 'Mở đầu', sources: [{ title: 'Sách' }] });
    const { scene } = await game.start();
    expect(scene).toMatchObject({ sceneId: 10, asset: { path: '/assets/a.json' } });
    expect(JSON.stringify(scene)).not.toContain('isCorrect');
    await game.reach(100);
    expect(await game.answer(100, 1001, 'k1')).toMatchObject({
      correct: false,
      ending: { title: 'Kết cục X' },
    });
    await game.retry(100, 'k1');
    expect(await game.answer(100, 1000, 'k2')).toEqual({
      correct: true,
      completed: false,
      nextSceneId: 11,
    });
    expect((await game.scene(11)).title).toBe('Cảnh 11');
    expect(await game.answer(110, 1100, 'k3')).toEqual({ correct: true, completed: true });
    expect(await game.summary()).toMatchObject({
      wrongCount: 1,
      retryCount: 1,
      endings: [{ title: 'Kết cục X', times: 1 }],
    });
    expect(api.calls.every((c) => c.route.startsWith('GET /admin/'))).toBe(true);
  });

  it('AC2: says why a chapter without a start scene cannot be previewed', async () => {
    fakeApi(editor({ startSceneId: null, scenes: [] }));
    await expect(previewBackend(1).chapter()).rejects.toMatchObject({
      code: 'PREVIEW_IMPOSSIBLE',
      message: expect.stringContaining('chưa có cảnh bắt đầu') as string,
    });
  });
});

describe('US-51 delete content', () => {
  it('AC1: asks first, then deletes the chapter and leaves', async () => {
    const api = fakeApi({ ...as('editor'), ...editor(), 'DELETE /admin/chapters/1': ok() });
    show(<ChapterEditor chapterId={1} />);
    await userEvent.click(await button('Xóa chương'));
    expect(screen.getByRole('dialog')).toHaveTextContent('Chương thử');
    expect(api.count('DELETE /admin/chapters/1')).toBe(0);
    await userEvent.click(await button('Xóa'));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/quan-tri/chuong'));
  });

  it('AC2: a published chapter is refused with the reason', async () => {
    fakeApi({
      ...as('admin'),
      ...editor({ status: 'published' }),
      'DELETE /admin/chapters/1': fail(409, 'CHAPTER_PUBLISHED', 'Cần gỡ xuất bản trước.'),
    });
    show(<ChapterEditor chapterId={1} />);
    await userEvent.click(await button('Xóa chương'));
    await userEvent.click(await button('Xóa'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cần gỡ xuất bản trước.');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('AC2: an ending in use lists the affected options', async () => {
    fakeApi({
      ...as('editor'),
      ...editor(),
      'DELETE /admin/endings/5': fail(409, 'ENDING_IN_USE', 'Đang dùng', {
        details: [{ contentType: 'option', contentId: 1001, label: 'Đuổi theo' }],
      }),
    });
    show(<ChapterEditor chapterId={1} />);
    await userEvent.click(await button('Mở Kết cục X'));
    await userEvent.click(await button('Xóa kết cục'));
    await userEvent.click(await button('Xóa'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Phương án: Đuổi theo');
  });
});

describe('US-52 3D files', () => {
  const asset = {
    assetId: 1,
    type: 'glb',
    path: '/api/v1/uploads/x.glb',
    name: 'Thuyền',
    sizeBytes: 1_572_864,
  };

  it('AC1: uploads a file and lists name, type and size', async () => {
    const api = fakeApi({
      'GET /admin/assets': ok([asset]),
      'POST /admin/assets?name=Thuy%E1%BB%81n%20nh%E1%BA%B9': ok({ assetId: 2 }),
    });
    render(<AssetManager />);
    expect(await screen.findByText('Mô hình .glb')).toBeVisible();
    expect(screen.getByText('1,5 MB')).toBeVisible();
    await userEvent.upload(screen.getByLabelText('Tệp 3D'), new File(['glTF'], 'Thuyền nhẹ.glb'));
    expect(screen.getByLabelText('Tên tài nguyên')).toHaveValue('Thuyền nhẹ');
    await userEvent.click(await button('Tải lên'));
    expect(await screen.findByRole('status')).toHaveTextContent('Đã tải lên');
    expect(api.calls.find((c) => c.route.startsWith('POST'))?.body).toBeInstanceOf(File);
    await waitFor(() => expect(api.count('GET /admin/assets')).toBe(2));
  });

  it('AC2: refuses a wrong type and a too large file with the reason', async () => {
    const api = fakeApi({ 'GET /admin/assets': ok([]) });
    render(<AssetManager />);
    const input = screen.getByLabelText('Tệp 3D');
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(input, new File(['x'], 'anh.png'));
    await user.click(await button('Tải lên'));
    expect(screen.getByText('Chỉ nhận tệp .glb hoặc .json')).toBeVisible();
    const big = new File(['x'], 'to.glb');
    Object.defineProperty(big, 'size', { value: 21 * 1024 * 1024 });
    await user.upload(input, big);
    await user.click(await button('Tải lên'));
    expect(screen.getByText(/vượt mức 20 MB/)).toBeVisible();
    expect(api.calls.filter((c) => c.route.startsWith('POST'))).toEqual([]);
  });

  it('writes sizes the Vietnamese way', () => {
    expect(formatSize(512)).toBe('0,5 KB');
    expect(formatSize(20 * 1024 * 1024)).toBe('20 MB');
  });
});

describe('US-53 feedback', () => {
  const item: AdminFeedback = {
    feedbackId: 9,
    type: 'history',
    message: 'Sai năm',
    status: 'new',
    chapterId: 1,
    sceneId: 12,
    endingId: null,
    placeLabel: 'Bạch Đằng, cảnh Bến sông',
    placeExists: true,
    userName: 'An',
    createdAt: '2026-01-01T00:00:00Z',
  };
  const list = (...feedbacks: AdminFeedback[]) =>
    ok({ feedbacks, total: feedbacks.length, pageSize: 20 });

  it('AC1: opens the place, saves the state and filters', async () => {
    const api = fakeApi({
      'GET /admin/feedbacks?type=&status=&page=1': list(item),
      'GET /admin/feedbacks?type=&status=done&page=1': list(),
      'PATCH /admin/feedbacks/9': ok(),
    });
    render(<FeedbackList />);
    expect(await screen.findByText('Sai năm')).toBeVisible();
    await userEvent.click(await button('Mở vị trí'));
    expect(router.push).toHaveBeenCalledWith('/quan-tri/chuong/1#scene-12');
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái của phản hồi 9'), 'Đang xử lý');
    await waitFor(() => expect(api.count('GET /admin/feedbacks?type=&status=&page=1')).toBe(2));
    expect(api.calls.find((c) => c.route.startsWith('PATCH'))?.body).toEqual({
      status: 'processing',
    });
    await userEvent.selectOptions(screen.getByLabelText('Trạng thái'), 'Đã xử lý');
    expect(await screen.findByText('Không có phản hồi nào khớp bộ lọc.')).toBeVisible();
  });

  it('AC2: says when the content is gone, and the feedback stays', async () => {
    fakeApi({
      'GET /admin/feedbacks?type=&status=&page=1': list({ ...item, placeExists: false }),
    });
    render(<FeedbackList />);
    await userEvent.click(await button('Mở vị trí'));
    expect(screen.getByRole('alert')).toHaveTextContent('Nội dung này không còn');
    expect(screen.getByText('Sai năm')).toBeVisible();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('US-35 statistics', () => {
  const stats = (over: object) =>
    ok([
      {
        chapterId: 1,
        title: 'Bạch Đằng',
        players: 0,
        completed: 0,
        choicePoints: [
          { choicePointId: 1, sceneTitle: 'Cảnh 1', question: 'Làm gì?', answers: 0, wrong: 0 },
        ],
        ...over,
      },
    ]);

  it('AC1: shows players, completion and wrong answers in percent', async () => {
    fakeApi({
      ...as('admin'),
      'GET /admin/stats': stats({
        players: 3,
        completed: 1,
        choicePoints: [
          { choicePointId: 1, sceneTitle: 'Cảnh 1', question: 'Làm gì?', answers: 8, wrong: 2 },
        ],
      }),
    });
    show(<Stats />);
    expect(await screen.findByText('33,3%')).toBeVisible();
    expect(screen.getByRole('cell', { name: '25%' })).toBeVisible();
  });

  it('AC2: a chapter nobody played says "chưa có dữ liệu"', async () => {
    fakeApi({ ...as('admin'), 'GET /admin/stats': stats({}) });
    show(<Stats />);
    expect(await screen.findByText(/Chương này chưa có dữ liệu/)).toBeVisible();
    expect(document.body).not.toHaveTextContent(/NaN|Infinity/);
  });

  it('criterion 4: editors do not see it', async () => {
    fakeApi(as('editor'));
    show(<Stats />);
    expect(await screen.findByText('Bạn không có quyền mở trang này')).toBeVisible();
  });
});

describe('US-54 progress of one player', () => {
  it('AC1: shows chapters, save point and choices, with nothing to change them', async () => {
    fakeApi({
      ...as('admin'),
      'GET /admin/users/7/progress': ok({
        user: { userId: 7, displayName: 'An', email: 'an@example.com', role: 'player' },
        chapters: [
          {
            chapterId: 1,
            title: 'Bạch Đằng',
            status: 'playing',
            runNo: 2,
            sceneTitle: 'Bến sông',
            atChoicePoint: true,
            updatedAt: '2026-01-01T00:00:00Z',
          },
        ],
        recentChoices: [
          {
            createdAt: '2026-01-01T00:00:00Z',
            chapterTitle: 'Bạch Đằng',
            question: 'Làm gì?',
            option: 'Đuổi theo',
            isCorrect: false,
          },
        ],
      }),
    });
    show(<UserProgress userId={7} />);
    expect(await screen.findByText(/điểm chọn “Bến sông”/)).toBeVisible();
    expect(screen.getByText('Đuổi theo')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('AC2: an unknown user is "không tìm thấy"', async () => {
    fakeApi({ ...as('admin'), 'GET /admin/users/8/progress': fail(404, 'USER_NOT_FOUND') });
    show(<UserProgress userId={8} />);
    expect(await screen.findByText('Không tìm thấy người dùng này.')).toBeVisible();
  });
});

describe('US-41 error log', () => {
  it('criterion 3: admins can read it', async () => {
    fakeApi({
      ...as('admin'),
      'GET /admin/logs': ok([
        { time: '2026-01-01T00:00:00Z', source: 'web', message: 'Không tải được tệp', path: '/' },
      ]),
    });
    show(<ErrorLogs />);
    expect(await screen.findByText('Không tải được tệp')).toBeVisible();
  });
});
