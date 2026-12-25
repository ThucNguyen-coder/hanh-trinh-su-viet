import { expect, test, type Locator } from '@playwright/test';
import { alerts, login, newPlayer, PASSWORD, STAFF } from './helpers';

const SOURCE = 'Đại Việt sử ký toàn thư';

async function verify(area: Locator): Promise<void> {
  for (const box of await area.getByLabel('Cần kiểm chứng').all()) await box.uncheck();
  for (const summary of await area.getByText(/^Nguồn đã gắn: 0$/).all()) await summary.click();
  for (const box of await area.getByLabel(new RegExp(SOURCE)).all()) await box.check();
}
async function saved(area: Locator, button: string): Promise<void> {
  await area.getByRole('button', { name: button }).click();
  await expect(area.getByText('Có thay đổi chưa lưu')).toHaveCount(0);
  await expect(area.getByRole('alert')).toHaveCount(0);
}

test('US-23 to 28, 60, 61, 62, 68: write a new chapter without code, publish and play it @smoke', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const title = `Chương thử ${info.project.name} ${Date.now()}`;
  await login(page, STAFF.admin);
  await page.goto('/quan-tri/chuong');
  await page.getByRole('button', { name: 'Tạo chương' }).click();
  await page.getByLabel('Tên chương').fill(title);
  await page.getByLabel('Thời kỳ').fill('Thời kỳ thử');
  await page.getByLabel('Mô tả').fill('Mô tả thử');
  await page.getByRole('button', { name: 'Tạo bản nháp' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('Trạng thái: Nháp')).toBeVisible();

  // US-68 AC2: an empty chapter cannot be published
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
  await expect(alerts(page)).toContainText('Chương chưa có cảnh bắt đầu.');
  await expect(alerts(page)).toContainText('tóm tắt diễn biến thật');

  // US-61
  const infoArea = page.locator('#chapter-info');
  await infoArea.getByLabel('Giới thiệu bối cảnh').fill('Đoạn mở đầu bằng tiếng Việt có dấu.');
  await infoArea.getByLabel('Tóm tắt diễn biến thật').fill('Phần tổng kết của chương thử.');
  await verify(infoArea);
  await infoArea.getByRole('button', { name: 'Lưu chương' }).click();
  await expect(infoArea.getByText('Có thay đổi chưa lưu')).toHaveCount(0);

  // US-26
  await page.getByText('Thêm kết cục', { exact: true }).first().click();
  const newEnding = page.locator('details', { hasText: 'Thêm kết cục' });
  await newEnding.getByLabel('Tiêu đề kết cục').fill('Kết cục thử');
  await newEnding.getByLabel('Hệ quả của lựa chọn').fill('Hệ quả thử');
  await newEnding.getByLabel('Giải thích lịch sử').fill('Giải thích thử');
  await verify(newEnding);
  await newEnding.getByRole('button', { name: 'Thêm kết cục' }).click();
  await expect(page.getByRole('heading', { name: 'Kết cục thử' })).toBeVisible();

  // US-24
  for (const name of ['Cảnh hai', 'Cảnh một']) {
    await page.getByLabel('Tên cảnh mới').fill(name);
    await page.getByLabel('Tài nguyên 3D', { exact: true }).selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Thêm cảnh' }).click();
    await expect(page.getByRole('heading', { name: new RegExp(`\\d\\. ${name}`) })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Đưa Cảnh một lên' }).click();
  await expect(page.getByRole('heading', { name: '1. Cảnh một' })).toBeVisible();
  await page.getByLabel('Cảnh bắt đầu').selectOption({ label: 'Cảnh một' });

  // US-60, US-25
  for (const [name, target] of [
    ['Cảnh một', 'Cảnh: Cảnh hai'],
    ['Cảnh hai', 'Hoàn thành chương'],
  ] as const) {
    const scene = page.locator('li[id^="scene-"]', { hasText: name }).filter({
      has: page.getByRole('heading', { name: new RegExp(`\\d\\. ${name}`) }),
    });
    const toggle = scene.getByRole('button', { name: `Mở ${name}` });
    if (await toggle.isVisible()) await toggle.click();
    await scene.getByRole('button', { name: 'Thêm dòng' }).click();
    await scene.getByLabel('Nội dung dòng 1').fill(`Lời dẫn của ${name}: nước rút, cọc lộ ra.`);
    await scene.getByLabel('Câu hỏi').fill(`Câu hỏi của ${name}?`);
    for (const n of [1, 2]) {
      await scene.getByRole('button', { name: 'Thêm phương án' }).click();
      await scene.getByLabel(`Nội dung phương án ${n}`).fill(n === 1 ? 'Chọn đúng' : 'Chọn sai');
    }
    await scene.getByLabel('Đánh dấu phương án 1 là đúng').check();
    await scene.getByLabel('Nơi phương án 1 dẫn tới').selectOption({ label: target });
    await scene
      .getByLabel('Nơi phương án 2 dẫn tới')
      .selectOption({ label: 'Kết cục: Kết cục thử' });
    await verify(scene);
    await scene.getByRole('button', { name: 'Lưu cảnh' }).click();
    await scene.getByRole('button', { name: 'Lưu lời thoại' }).click();
    await saved(scene, 'Lưu điểm chọn');
  }

  await page.getByRole('button', { name: 'Kiểm tra' }).click();
  await expect(page.getByText('Chương hợp lệ, xuất bản được.')).toBeVisible();
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
  await expect(page.getByText('Trạng thái: Đã xuất bản')).toBeVisible();
  await page.goto('/quan-tri/chuong');
  await page.getByLabel(`Hiển thị của ${title}`).selectOption({ label: 'Mở chơi' });
  await expect(page.getByLabel(`Hiển thị của ${title}`)).toBeEnabled();

  // the new chapter works in the game
  await page.goto('/');
  await page
    .getByRole('listitem')
    .filter({ hasText: title })
    .getByRole('link', { name: 'Bắt đầu' })
    .click();
  await expect(page.getByText('Đoạn mở đầu bằng tiếng Việt có dấu.')).toBeVisible();
  await page.getByRole('button', { name: 'Vào cảnh đầu tiên' }).click();
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  for (const name of ['Cảnh một', 'Cảnh hai']) {
    await expect(page.getByText(`Lời dẫn của ${name}: nước rút, cọc lộ ra.`)).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp', exact: true }).click();
    await expect(page.getByRole('heading', { name: `Câu hỏi của ${name}?` })).toBeVisible();
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: 'Chọn đúng' }).click();
  }
  await expect(page.getByText('Phần tổng kết của chương thử.')).toBeVisible();

  // US-68 AC3: take it back
  await page.goto('/quan-tri/chuong');
  await page.getByRole('link', { name: title }).click();
  await page.getByRole('button', { name: 'Gỡ xuất bản' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Gỡ xuất bản' }).click();
  await expect(page.getByText('Trạng thái: Nháp')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Bắt đầu' }).first()).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
});

test('US-32: a locked account is thrown out and cannot log in', async ({ page, browser }) => {
  const other = await browser.newContext();
  const player = await other.newPage();
  const email = await newPlayer(player);

  await login(page, STAFF.admin);
  await page.goto('/quan-tri/nguoi-dung');
  await page.getByLabel('Tìm theo tên hoặc email').fill(email);
  await page.getByRole('button', { name: 'Tìm' }).click();
  await page.getByRole('button', { name: `Khóa ${email}` }).click();
  await page.getByRole('button', { name: 'Xác nhận' }).click();
  await expect(page.getByText('Đã khóa')).toBeVisible();

  await player.reload();
  await expect(player.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
  await player.goto('/dang-nhap');
  await player.getByLabel('Email').fill(email);
  await player.getByLabel('Mật khẩu').fill(PASSWORD);
  await player.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(player.getByText(/đã bị khóa/)).toBeVisible();
  await other.close();
});
