import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  alerts,
  choose,
  login,
  logout,
  mailLink,
  newPlayer,
  optionOf,
  PASSWORD,
  readToChoice,
  seed,
  STAFF,
  startChapter,
  seededChapter,
} from './helpers';

/** The smallest useful .glb: one red triangle, written by hand. */
function triangle(padding = 0): Buffer {
  const bin = Buffer.alloc(36 + padding);
  [-4, 0, 0, 4, 0, 0, 0, 8, 0].forEach((v, i) => bin.writeFloatLE(v, i * 4));
  const text = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    materials: [
      { doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.1, 0.1, 1] } },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [-4, 0, 0],
        max: [4, 8, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ byteLength: bin.length }],
  });
  const json = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4));
  const chunk = (type: number, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(data.length, 0);
    head.writeUInt32LE(type, 4);
    return Buffer.concat([head, data]);
  };
  const body = Buffer.concat([chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]);
  const head = Buffer.from('glTF\0\0\0\0\0\0\0\0', 'latin1');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head, body]);
}

const upload = async (page: Page, name: string, buffer: Buffer) => {
  await page.goto('/quan-tri/tai-nguyen');
  await page
    .getByLabel('Tệp 3D')
    .setInputFiles({ name: `${name}.glb`, mimeType: 'model/gltf-binary', buffer });
  await page.getByRole('button', { name: 'Tải lên' }).click();
};

test('US-05: a guest plays the trial, is invited to sign up, and a reload starts over @smoke', async ({
  page,
}) => {
  const saved: string[] = [];
  page.on('request', (r) => r.method() !== 'GET' && saved.push(new URL(r.url()).pathname));
  await page.goto('/');
  await page.getByRole('link', { name: /Chơi thử/ }).click();
  await page.getByRole('button', { name: 'Vào cảnh đầu tiên' }).click();
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  await readToChoice(page, 0);
  await page.reload();
  await page.getByRole('button', { name: 'Vào cảnh đầu tiên' }).click();
  await readToChoice(page, 0);
  await choose(page, 0, 'wrong');
  await expect(page.getByText('Lịch sử đã diễn ra thế nào')).toBeVisible();
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await choose(page, 0, 'right');
  await page.getByRole('link', { name: 'Đăng ký để chơi tiếp' }).click();
  await expect(page).toHaveURL(/dang-ky$/);
  expect(new Set(saved)).toEqual(new Set(['/api/v1/trial/answer']));
});

test('US-04: a forgotten password is replaced through the emailed link, once', async ({ page }) => {
  const email = await newPlayer(page);
  await logout(page);
  await page.goto('/dang-nhap');
  await page.getByRole('link', { name: 'Quên mật khẩu?' }).click();
  await page.getByLabel('Email đã đăng ký').fill(email);
  await page.getByRole('button', { name: /Gửi liên kết/ }).click();
  await expect(page.getByText(/Nếu email này có tài khoản/)).toBeVisible();

  const link = await mailLink(email, '/dat-lai-mat-khau');
  await page.goto(link);
  const next = `moi-${randomUUID()}`;
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill(next);
  await page.getByLabel('Nhập lại mật khẩu mới').fill(next);
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(page.getByText(/Đã đổi mật khẩu/)).toBeVisible();
  await login(page, email, next);
  await logout(page);
  await page.goto(link);
  await expect(alerts(page)).toContainText('không còn hiệu lực');
});

test('US-07, 19, 46, 47, 53: feedback reaches the editor; collection, profile and deletion', async ({
  page,
  browser,
}) => {
  const email = await newPlayer(page);
  await startChapter(page);
  await readToChoice(page, 0);
  await choose(page, 0, 'wrong');
  const message = `Góp ý ${randomUUID()}`;
  await expect(page.getByText('Lịch sử đã diễn ra thế nào')).toBeVisible();
  await page.getByRole('button', { name: 'Báo lỗi' }).click();
  await page.getByLabel('Mô tả').fill(message);
  await page.getByRole('button', { name: 'Gửi phản hồi' }).click();
  await expect(page.getByText(/Đã gửi phản hồi/)).toBeVisible();

  // the editor opens the exact ending
  const staff = await (await browser.newContext()).newPage();
  await login(staff, STAFF.editor);
  await staff.goto('/quan-tri/phan-hoi');
  const item = staff.getByRole('listitem').filter({ hasText: message });
  await expect(item).toContainText('Sai nội dung lịch sử');
  await item.getByLabel(/Trạng thái của phản hồi/).selectOption({ label: 'Đang xử lý' });
  await staff.getByLabel('Trạng thái', { exact: true }).selectOption({ label: 'Đang xử lý' });
  await item.getByRole('button', { name: 'Mở vị trí' }).click();
  await expect(staff.getByRole('button', { name: /^Đóng / })).toBeInViewport();
  await staff.context().close();

  // the player finds the ending again
  await page.goto('/bo-suu-tap');
  await expect(page.getByText(/^Đã mở 1\//)).toBeVisible();
  await page.getByRole('main').getByRole('listitem').getByRole('button').first().click();
  await expect(page.getByRole('dialog')).toContainText('Lịch sử đã diễn ra thế nào');
  await page.getByRole('button', { name: 'Đóng' }).click();

  await page.goto('/ho-so');
  await page.getByLabel('Tên hiển thị').fill('Tên đã đổi');
  await page.getByRole('button', { name: 'Lưu tên' }).click();
  await expect(page.getByRole('link', { name: 'Tên đã đổi' })).toBeVisible();
  await page.getByRole('button', { name: 'Xóa tài khoản' }).click();
  await page.getByLabel('Nhập mật khẩu để xác nhận').fill(PASSWORD);
  await page.getByRole('button', { name: 'Xóa vĩnh viễn' }).click();
  await expect(page.getByText(/đã được xóa/)).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(alerts(page)).toBeVisible();
});

test('US-29, 30, 51, 52: upload a model, preview the draft, submit, send back, delete', async ({
  page,
  browser,
}, info) => {
  const id = Date.now();
  const [title, model] = [`Chương duyệt ${id}`, `Khối thử ${id}`];
  await login(page, STAFF.editor);
  // 15 MB: also proves that the web server passes large files on
  await upload(page, model, triangle(15 * 1024 * 1024));
  await expect(page.getByText(/Đã tải lên/)).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: model })).toContainText('15 MB');
  await upload(page, 'giả mạo', Buffer.from('không phải mô hình'));
  await expect(alerts(page)).toContainText('không đúng định dạng');

  await page.goto('/quan-tri/chuong');
  await page.getByRole('button', { name: 'Tạo chương' }).click();
  await page.getByLabel('Tên chương').fill(title);
  await page.getByLabel('Thời kỳ').fill('Thời kỳ thử');
  await page.getByLabel('Mô tả').fill('Mô tả thử');
  await page.getByRole('button', { name: 'Tạo bản nháp' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  const address = page.url();

  // US-30 AC2
  await page.getByRole('link', { name: 'Xem trước' }).click();
  await expect(page.getByText('Chương chưa có cảnh bắt đầu.')).toBeVisible();
  await page.getByRole('button', { name: 'Về trang soạn chương' }).click();

  await page.getByText('Thêm kết cục', { exact: true }).first().click();
  const newEnding = page.locator('details', { hasText: 'Thêm kết cục' });
  await newEnding.getByLabel('Tiêu đề kết cục').fill('Kết cục thử');
  await newEnding.getByLabel('Hệ quả của lựa chọn').fill('Hệ quả thử');
  await newEnding.getByLabel('Giải thích lịch sử').fill('Giải thích thử');
  await newEnding.getByRole('button', { name: 'Thêm kết cục' }).click();
  await expect(page.getByRole('heading', { name: 'Kết cục thử' })).toBeVisible();
  await page.getByLabel('Tên cảnh mới').fill('Cảnh có mô hình');
  await page.getByLabel('Tài nguyên 3D', { exact: true }).selectOption({ label: model });
  await page.getByRole('button', { name: 'Thêm cảnh' }).click();
  await page.getByLabel('Câu hỏi').fill('Câu hỏi thử?');
  for (const n of [1, 2]) {
    await page.getByRole('button', { name: 'Thêm phương án' }).click();
    await page.getByLabel(`Nội dung phương án ${n}`).fill(n === 1 ? 'Chọn đúng' : 'Chọn sai');
  }
  await page.getByLabel('Đánh dấu phương án 1 là đúng').check();
  await page.getByLabel('Nơi phương án 1 dẫn tới').selectOption({ label: 'Hoàn thành chương' });
  await page.getByLabel('Nơi phương án 2 dẫn tới').selectOption({ label: 'Kết cục: Kết cục thử' });
  await page.getByRole('button', { name: 'Lưu điểm chọn' }).click();
  await expect(page.getByRole('button', { name: 'Xóa điểm chọn' })).toBeVisible();

  // US-30 AC1, with the uploaded model on screen
  await page.getByRole('link', { name: 'Xem trước' }).click();
  await expect(page.getByText('Xem trước, không lưu tiến trình')).toBeVisible();
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: info.outputPath('uploaded-model.png') });
  await page.getByRole('button', { name: 'Chọn đúng' }).click();
  await expect(page.getByText(`Hoàn thành: ${title}`)).toBeVisible();
  await page.getByRole('button', { name: 'Về trang soạn chương' }).click();

  // US-29: submit; the admin finds it, cannot approve it yet, and sends it back
  await page.getByRole('button', { name: 'Gửi duyệt' }).click();
  await expect(page.getByText('Trạng thái: Chờ duyệt')).toBeVisible();
  const admin = await (await browser.newContext()).newPage();
  await login(admin, STAFF.admin);
  await admin.goto('/quan-tri/chuong');
  await admin.getByRole('link', { name: `Xem ${title}` }).click();
  await admin.getByRole('button', { name: 'Duyệt và xuất bản' }).click();
  await expect(alerts(admin)).toContainText('Chưa xuất bản được');
  await admin.getByRole('button', { name: 'Trả lại' }).click();
  await admin.getByLabel('Lý do trả lại').fill('Chưa có nguồn');
  await admin.getByRole('dialog').getByRole('button', { name: 'Trả lại' }).click();
  await expect(admin.getByText('Trạng thái: Nháp')).toBeVisible();
  await admin.context().close();
  await page.goto(address);
  await expect(page.getByText('Lý do: Chưa có nguồn').first()).toBeVisible();

  // US-52 criterion 4, US-51
  await page.goto('/quan-tri/tai-nguyen');
  await page.getByRole('button', { name: `Xóa ${model}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa' }).click();
  await expect(alerts(page)).toContainText('Cảnh có mô hình');
  await page.goto(address);
  await page.getByRole('button', { name: 'Xóa chương' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa' }).click();
  await expect(page.getByRole('heading', { name: 'Chương', exact: true })).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
  await page.goto('/quan-tri/tai-nguyen');
  await page.getByRole('button', { name: `Xóa ${model}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa' }).click();
  await expect(page.getByText(model)).toHaveCount(0);
});

test('US-35, 41, 54, 63: statistics, log, support view, 404 and the public pages @smoke', async ({
  page,
  browser,
}) => {
  const guest = await (await browser.newContext()).newPage();
  const missing = await guest.goto('/khong-co-trang-nay');
  expect(missing?.status()).toBe(404);
  await guest.getByRole('link', { name: 'Về trang chủ' }).click();
  await expect(guest.getByRole('heading', { name: 'Các chương' })).toBeVisible();
  await guest.getByRole('link', { name: 'Giới thiệu', exact: true }).click();
  await expect(guest.getByText('Trần Lê Thiện Trung')).toBeVisible();
  await expect(guest.getByText('Đại Việt sử ký toàn thư').first()).toBeVisible();
  await guest.goto('/dieu-khoan');
  await expect(guest.getByText('Chúng tôi lưu gì và để làm gì')).toBeVisible();

  const email = await newPlayer(guest);
  await guest.route('**/assets/scenes/**', (route) => route.abort());
  await guest.goto('/');
  await seededChapter(guest).getByRole('link', { name: 'Bắt đầu' }).click();
  await expect(guest.getByText('Không tải được chương')).toBeVisible();
  await guest.unroute('**/assets/scenes/**');
  await startChapter(guest);
  await readToChoice(guest, 0);
  await choose(guest, 0, 'wrong');
  await expect(guest.getByText('Lịch sử đã diễn ra thế nào')).toBeVisible();
  await guest.context().close();

  await login(page, STAFF.admin);
  await page.goto('/quan-tri/nhat-ky');
  await expect(page.getByText(/Không tải được tệp \/assets\/scenes\//).first()).toBeVisible();
  await page.goto('/quan-tri/thong-ke');
  const chapter = page.locator('section', { hasText: seed.chapter.title });
  await expect(chapter).toContainText('Số người chơi');
  await expect(chapter.getByRole('row')).toHaveCount(seed.scenes.length + 1);
  await page.goto('/quan-tri/nguoi-dung');
  await page.getByLabel('Tìm theo tên hoặc email').fill('khong-ai-ca@example.com');
  await page.getByRole('button', { name: 'Tìm' }).click();
  await expect(page.getByText(/Không tìm thấy/)).toBeVisible();
  await page.getByLabel('Tìm theo tên hoặc email').fill(email);
  await page.getByRole('button', { name: 'Tìm' }).click();
  await page.getByRole('link', { name: `Xem tiến trình của ${email}` }).click();
  await expect(page.getByText(`điểm chọn “${seed.scenes[0]!.title}”`)).toBeVisible();
  await expect(page.getByRole('cell', { name: optionOf(0, 'wrong') })).toBeVisible();
});
