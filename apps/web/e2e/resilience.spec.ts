import { expect, test } from '@playwright/test';
import { alerts, choose, newPlayer, PASSWORD, readToChoice, seed, startChapter } from './helpers';

test('US-49: a lost connection is explained and the waiting answer is sent later', async ({
  page,
  context,
}) => {
  await newPlayer(page);
  await startChapter(page);
  await readToChoice(page, 0);
  await context.setOffline(true);
  await choose(page, 0, 'right');
  await expect(page.getByText(/Mất kết nối mạng\. Chưa lưu/)).toBeVisible();
  // AC2: the game still answers
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  // AC1
  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: seed.scenes[1]!.title })).toBeVisible();
  await expect(page.getByText(/Mất kết nối mạng/)).toHaveCount(0);
});

test('US-50: an expired session asks for the password and keeps the choice', async ({
  page,
  context,
}) => {
  await newPlayer(page);
  await startChapter(page);
  await readToChoice(page, 0);
  await context.clearCookies();
  await choose(page, 0, 'wrong');
  const dialog = page.getByRole('dialog', { name: 'Phiên đăng nhập đã hết hạn' });
  await dialog.getByLabel('Mật khẩu').fill('mat-khau-sai');
  await dialog.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(alerts(page).filter({ hasText: 'không đúng' })).toBeVisible();
  await dialog.getByLabel('Mật khẩu').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByText('Lịch sử đã diễn ra thế nào')).toBeVisible();
});

test('US-21: settings are remembered after a reload', async ({ page }) => {
  await newPlayer(page);
  await startChapter(page);
  await readToChoice(page, 0);
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByLabel('Tắt tiếng').check();
  await page.getByLabel('Chất lượng đồ họa').selectOption({ label: 'Thấp' });
  await page.reload();
  await expect(page.getByRole('heading', { name: seed.scenes[0]!.question })).toBeVisible();
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByLabel('Tắt tiếng')).toBeChecked();
  await expect(page.getByLabel('Chất lượng đồ họa')).toHaveValue('low');
});
