import './navigation';
import type { AdminChapter } from '@su-viet/shared';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fail, fakeApi, ok } from './fake-api';
import { ChapterEditor } from '@/components/admin/chapter-editor';
import { ChapterTable } from '@/components/admin/chapter-table';
import { NeedsCheckList } from '@/components/admin/needs-check-list';
import { SourceManager } from '@/components/admin/source-manager';
import { UserManager } from '@/components/admin/user-manager';
import { SessionProvider } from '@/components/site/session';

const evidence = { sourceIds: [], needsCheck: false };
const chapter = (over: Partial<AdminChapter> = {}): AdminChapter => ({
  chapterId: 1,
  title: 'Chương thử',
  description: 'Mô tả',
  era: 'Thế kỷ X',
  sortOrder: 1,
  visibility: 'hidden',
  status: 'draft',
  intro: null,
  summary: null,
  startSceneId: 10,
  publishLogs: [],
  ...evidence,
  scenes: [
    {
      sceneId: 10,
      title: 'Cảnh A',
      assetId: 1,
      sortOrder: 1,
      ...evidence,
      lines: [
        { lineId: 1, speaker: 'Lính', content: 'Câu một', ...evidence },
        { lineId: 2, speaker: null, content: 'Câu hai', ...evidence },
      ],
      choicePoint: null,
    },
    {
      sceneId: 11,
      title: 'Cảnh B',
      assetId: 1,
      sortOrder: 2,
      ...evidence,
      lines: [],
      choicePoint: null,
    },
  ],
  endings: [
    { endingId: 5, title: 'Kết cục X', consequence: 'Hệ quả', explanation: 'Vì sao', ...evidence },
  ],
  ...over,
});
const source = {
  sourceId: 3,
  title: 'Sách thử',
  author: null,
  year: null,
  pageOrUrl: 'tr. 1',
  usageCount: 2,
};
const asset = {
  assetId: 1,
  type: 'scene-json',
  path: '/assets/a.json',
  name: 'Bến sông',
  sizeBytes: 1,
};
const routes = (over: Partial<AdminChapter> = {}) => ({
  'GET /admin/chapters/1': ok(chapter(over)),
  'GET /admin/sources': ok([source]),
  'GET /admin/assets': ok([asset]),
});
const openScene = async (name = 'Cảnh A') => {
  await userEvent.click(await screen.findByRole('button', { name: `Mở ${name}` }));
};

describe('US-23 chapters', () => {
  it('AC2: marks the missing field and does not save', async () => {
    const api = fakeApi({ 'GET /admin/chapters': ok([]) });
    render(<ChapterTable />);
    await userEvent.click(await screen.findByRole('button', { name: 'Tạo chương' }));
    await userEvent.type(screen.getByLabelText('Tên chương'), 'Chương mới');
    await userEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp' }));
    expect(screen.getByLabelText('Thời kỳ')).toBeInvalid();
    expect(screen.getByLabelText('Mô tả')).toBeInvalid();
    expect(screen.getByLabelText('Tên chương')).toBeValid();
    expect(api.count('POST /admin/chapters')).toBe(0);
  });
});

describe('US-62 order and visibility', () => {
  const rows = [1, 2].map((n) => ({
    chapterId: n,
    title: `Chương ${n}`,
    era: 'X',
    sortOrder: n,
    visibility: 'hidden',
    status: 'draft',
    sceneCount: 0,
  }));

  it('AC1: sends the new order', async () => {
    const api = fakeApi({ 'GET /admin/chapters': ok(rows), 'PUT /admin/chapters/order': ok() });
    render(<ChapterTable />);
    await userEvent.click(await screen.findByRole('button', { name: 'Đưa Chương 2 lên' }));
    expect(api.calls.find((c) => c.route.startsWith('PUT'))?.body).toEqual({ ids: [2, 1] });
  });

  it('AC2: an unpublished chapter cannot be opened, and the screen says why', async () => {
    fakeApi({
      'GET /admin/chapters': ok(rows),
      'PUT /admin/chapters/1/visibility': fail(409, 'PUBLISH_FIRST', 'Cần xuất bản trước'),
    });
    render(<ChapterTable />);
    const select = await screen.findByLabelText('Hiển thị của Chương 1');
    await userEvent.selectOptions(select, 'Mở chơi');
    expect(await screen.findByRole('alert')).toHaveTextContent('Cần xuất bản trước');
    expect(screen.getByLabelText('Hiển thị của Chương 1')).toHaveValue('hidden');
  });
});

describe('US-24 scenes', () => {
  it('AC1: adds a scene with a 3D asset from the list', async () => {
    const api = fakeApi({ ...routes(), 'POST /admin/chapters/1/scenes': ok({ sceneId: 11 }) });
    render(<ChapterEditor chapterId={1} />);
    await userEvent.type(await screen.findByLabelText('Tên cảnh mới'), 'Cảnh C');
    await userEvent.click(screen.getByRole('button', { name: 'Thêm cảnh' }));
    expect(screen.getByLabelText('Tài nguyên 3D')).toBeInvalid();
    await userEvent.selectOptions(screen.getByLabelText('Tài nguyên 3D'), 'Bến sông');
    await userEvent.click(screen.getByRole('button', { name: 'Thêm cảnh' }));
    const sent = api.calls.filter((c) => c.route.startsWith('POST'));
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({ title: 'Cảnh C', assetId: 1 });
  });

  it('AC2: a scene in use is not deleted and the affected places are listed', async () => {
    vi.stubGlobal('confirm', () => true);
    fakeApi({
      ...routes(),
      'DELETE /admin/scenes/10': fail(409, 'SCENE_IN_USE', 'Cảnh đang được dùng', {
        details: [{ contentType: 'option', contentId: 9, label: 'Đi về bến' }],
      }),
    });
    render(<ChapterEditor chapterId={1} />);
    await openScene();
    await userEvent.click(screen.getAllByRole('button', { name: 'Xóa cảnh' })[0]!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Phương án: Đi về bến');
  });
});

describe('US-60 dialogue', () => {
  it('AC1: edits, reorders, deletes and adds lines, then saves them in order', async () => {
    const api = fakeApi({ ...routes(), 'PUT /admin/scenes/10/dialogues': ok() });
    render(<ChapterEditor chapterId={1} />);
    await openScene();
    await userEvent.click(screen.getByRole('button', { name: 'Đưa dòng 2 lên' }));
    await userEvent.click(screen.getByRole('button', { name: 'Xóa dòng 2' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Thêm dòng' })[0]!);
    await userEvent.type(screen.getByLabelText('Nội dung dòng 2'), 'Nước đã rút, đánh thôi!');
    await userEvent.click(screen.getAllByRole('button', { name: 'Lưu lời thoại' })[0]!);
    await waitFor(() => expect(api.count('PUT /admin/scenes/10/dialogues')).toBe(1));
    const { lines } = api.calls.find((c) => c.route.endsWith('dialogues'))?.body as {
      lines: unknown[];
    };
    expect(lines).toEqual([
      { lineId: 2, speaker: null, content: 'Câu hai', ...evidence },
      // a new line is unverified until somebody attaches a source
      {
        lineId: null,
        speaker: null,
        content: 'Nước đã rút, đánh thôi!',
        sourceIds: [],
        needsCheck: true,
      },
    ]);
  });

  it('AC2: an empty line is not saved', async () => {
    const api = fakeApi(routes());
    render(<ChapterEditor chapterId={1} />);
    await openScene();
    await userEvent.clear(screen.getByLabelText('Nội dung dòng 1'));
    await userEvent.click(screen.getAllByRole('button', { name: 'Lưu lời thoại' })[0]!);
    expect(screen.getByLabelText('Nội dung dòng 1')).toBeInvalid();
    expect(api.count('PUT /admin/scenes/10/dialogues')).toBe(0);
  });
});

describe('US-25 choice points', () => {
  const add = (content: string, n: number) =>
    userEvent.type(screen.getByLabelText(`Nội dung phương án ${n}`), content);
  const prepare = async (extra = {}) => {
    const api = fakeApi({ ...routes(), ...extra });
    render(<ChapterEditor chapterId={1} />);
    await openScene();
    await userEvent.type(screen.getAllByLabelText('Câu hỏi')[0]!, 'Làm gì?');
    return api;
  };
  const addOption = () =>
    userEvent.click(screen.getAllByRole('button', { name: 'Thêm phương án' })[0]!);
  const save = () => userEvent.click(screen.getAllByRole('button', { name: 'Lưu điểm chọn' })[0]!);

  it('AC1: saves options with their targets', async () => {
    const api = await prepare({ 'PUT /admin/scenes/10/choice-point': ok({ choicePointId: 1 }) });
    await addOption();
    await add('Đúng', 1);
    await userEvent.click(screen.getByLabelText('Đánh dấu phương án 1 là đúng'));
    await userEvent.selectOptions(screen.getByLabelText('Nơi phương án 1 dẫn tới'), 'Cảnh: Cảnh B');
    await addOption();
    await add('Sai', 2);
    await userEvent.selectOptions(
      screen.getByLabelText('Nơi phương án 2 dẫn tới'),
      'Kết cục: Kết cục X',
    );
    await save();
    const body = api.calls.find((c) => c.route.endsWith('choice-point'))?.body;
    expect(body).toMatchObject({
      question: 'Làm gì?',
      options: [
        { content: 'Đúng', isCorrect: true, target: { type: 'scene', sceneId: 11 } },
        { content: 'Sai', isCorrect: false, target: { type: 'ending', endingId: 5 } },
      ],
    });
  });

  it('AC2: refuses one option, no right option, or an option leading nowhere', async () => {
    const api = await prepare();
    await addOption();
    await add('Một', 1);
    await userEvent.selectOptions(
      screen.getByLabelText('Nơi phương án 1 dẫn tới'),
      'Kết cục: Kết cục X',
    );
    await save();
    expect(screen.getByText('Cần ít nhất hai phương án')).toBeVisible();
    await addOption();
    await add('Hai', 2);
    await save();
    expect(screen.getByLabelText('Nơi phương án 2 dẫn tới')).toBeInvalid();
    await userEvent.selectOptions(
      screen.getByLabelText('Nơi phương án 2 dẫn tới'),
      'Kết cục: Kết cục X',
    );
    await save();
    expect(screen.getByText('Cần ít nhất một phương án đúng')).toBeVisible();
    expect(api.count('PUT /admin/scenes/10/choice-point')).toBe(0);
  });
});

describe('US-26 endings', () => {
  it('AC2: an ending without an explanation is not saved', async () => {
    const api = fakeApi(routes());
    render(<ChapterEditor chapterId={1} />);
    await openScene('Kết cục X');
    await userEvent.clear(screen.getAllByLabelText('Giải thích lịch sử')[0]!);
    await userEvent.click(screen.getByRole('button', { name: 'Lưu kết cục' }));
    expect(screen.getAllByLabelText('Giải thích lịch sử')[0]).toBeInvalid();
    expect(api.count('PUT /admin/endings/5')).toBe(0);
  });
});

describe('US-27 sources', () => {
  it('AC1: adds a source; AC2: a used source is kept and its uses are listed', async () => {
    const api = fakeApi({
      'GET /admin/sources': ok([source]),
      'POST /admin/sources': ok({ sourceId: 4 }),
      'DELETE /admin/sources/3': fail(409, 'SOURCE_IN_USE', 'Nguồn đang được dùng', {
        details: [{ contentType: 'ending', contentId: 5, label: 'Kết cục X' }],
      }),
    });
    render(<SourceManager />);
    await userEvent.click(await screen.findByRole('button', { name: 'Thêm nguồn' }));
    await userEvent.type(screen.getByLabelText('Tên tài liệu'), 'Tài liệu mới');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu nguồn' }));
    expect(screen.getByLabelText('Trang hoặc đường dẫn')).toBeInvalid();
    await userEvent.type(screen.getByLabelText('Trang hoặc đường dẫn'), 'tr. 20');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu nguồn' }));
    await waitFor(() => expect(api.count('POST /admin/sources')).toBe(1));

    await userEvent.click(await screen.findByRole('button', { name: 'Xóa Sách thử' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kết cục: Kết cục X');
    expect(screen.getByText('Sách thử')).toBeVisible();
  });
});

describe('US-28, US-68 checking and publishing', () => {
  const issue = {
    contentType: 'ending',
    contentId: 5,
    label: 'Kết cục X',
    level: 'error',
    code: 'ENDING_WITHOUT_SOURCE',
    message: 'Kết cục chưa có nguồn tư liệu.',
  };

  it('US-28 AC1: removes the flag after attaching a source', async () => {
    const api = fakeApi({
      ...routes({ endings: [{ ...chapter().endings[0]!, needsCheck: true }] }),
      'PUT /admin/endings/5': ok({ endingId: 5 }),
    });
    render(<ChapterEditor chapterId={1} />);
    await openScene('Kết cục X');
    const item = document.getElementById('ending-5')!;
    await userEvent.click(within(item).getByLabelText('Cần kiểm chứng'));
    await userEvent.click(within(item).getByText('Nguồn đã gắn: 0'));
    await userEvent.click(within(item).getByLabelText('Sách thử'));
    await userEvent.click(within(item).getByRole('button', { name: 'Lưu kết cục' }));
    await waitFor(() => expect(api.count('PUT /admin/endings/5')).toBe(1));
    expect(api.calls.find((c) => c.route.startsWith('PUT'))?.body).toMatchObject({
      sourceIds: [3],
      needsCheck: false,
    });
  });

  it('US-28: the list can be filtered by chapter', async () => {
    const api = fakeApi({
      'GET /admin/chapters': ok([{ chapterId: 1, title: 'Chương thử' }]),
      'GET /admin/needs-check': ok([
        { ...issue, chapterId: 1, chapterTitle: 'Chương thử', label: 'Mục A' },
      ]),
      'GET /admin/needs-check?chapterId=1': ok([]),
    });
    render(<NeedsCheckList />);
    expect(await screen.findByText('Kết cục: Mục A')).toBeVisible();
    await userEvent.selectOptions(screen.getByLabelText('Chương'), 'Chương thử');
    expect(await screen.findByText('Không còn nội dung nào cần kiểm chứng.')).toBeVisible();
    expect(api.count('GET /admin/needs-check?chapterId=1')).toBe(1);
  });

  it('US-68 AC2: publishing is blocked, and each problem leads to its content', async () => {
    fakeApi({
      ...routes(),
      'POST /admin/chapters/1/publish': fail(409, 'CHAPTER_NOT_READY', '', { details: [issue] }),
    });
    render(<ChapterEditor chapterId={1} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Xuất bản' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kết cục chưa có nguồn tư liệu.');
    await userEvent.click(screen.getByRole('button', { name: 'Kết cục: Kết cục X' }));
    expect(screen.getByRole('button', { name: 'Đóng Kết cục X' })).toBeVisible();
  });

  it('US-68 AC4: says when the chapter is valid', async () => {
    fakeApi({ ...routes(), 'GET /admin/chapters/1/check': ok({ issues: [] }) });
    render(<ChapterEditor chapterId={1} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Kiểm tra' }));
    expect(await screen.findByText(/Chương hợp lệ/)).toBeVisible();
  });

  it('a published chapter can be read but not edited', async () => {
    fakeApi(routes({ status: 'published' }));
    render(<ChapterEditor chapterId={1} />);
    await openScene();
    expect(screen.getByLabelText('Nội dung dòng 1')).toBeDisabled();
    expect(screen.getByLabelText('Tên chương')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Thêm cảnh' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gỡ xuất bản' })).toBeEnabled();
  });
});

describe('US-32, US-33 users', () => {
  const admin = { userId: 1, displayName: 'Quản', email: 'a@example.com', role: 'admin' };
  const user = {
    userId: 2,
    displayName: 'Bình',
    email: 'b@example.com',
    role: 'player',
    isLocked: false,
    isEmailVerified: true,
    createdAt: '2026-01-02T03:04:05.000Z',
  };
  const page = (users: unknown[]) => ok({ users, total: users.length, pageSize: 20 });
  const show = () =>
    render(
      <SessionProvider>
        <UserManager />
      </SessionProvider>,
    );

  it('finds a user, asks, locks and shows the new state', async () => {
    const api = fakeApi({
      'GET /me': ok(admin),
      'GET /admin/users?search=&page=1': page([user]),
      'GET /admin/users?search=b%40example.com&page=1': page([user]),
      'PATCH /admin/users/2': ok({ ...user, isLocked: true }),
    });
    show();
    await userEvent.type(await screen.findByLabelText('Tìm theo tên hoặc email'), 'b@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Khóa b@example.com' }));
    expect(api.count('PATCH /admin/users/2')).toBe(0);
    api.set('GET /admin/users?search=b%40example.com&page=1', page([{ ...user, isLocked: true }]));
    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByText('Đã khóa')).toBeVisible();
    expect(api.calls.find((c) => c.route.startsWith('PATCH'))?.body).toEqual({ isLocked: true });
  });

  it.each([
    ['US-32 AC2', 'CANNOT_LOCK_SELF', 'Bạn không thể tự khóa tài khoản của mình.'],
    ['US-33 AC2', 'LAST_ADMIN', 'Hệ thống phải còn ít nhất một quản trị viên.'],
  ])('%s: shows why the change was refused', async (_, code, message) => {
    fakeApi({
      'GET /me': ok(admin),
      'GET /admin/users?search=&page=1': page([user]),
      'PATCH /admin/users/2': fail(409, code, message),
    });
    show();
    await userEvent.selectOptions(
      await screen.findByLabelText('Vai trò của b@example.com'),
      'Biên tập viên',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Vai trò của b@example.com')).toHaveValue('player');
  });

  it('US-33 AC3: editors do not get this page', async () => {
    fakeApi({ 'GET /me': ok({ ...admin, role: 'editor' }) });
    show();
    expect(await screen.findByText('Bạn không có quyền mở trang này')).toBeVisible();
  });
});
