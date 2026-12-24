import { expect, test } from '@playwright/test';
import { login, newPlayer, PASSWORD, STAFF } from './helpers';

test('US-01: a guest sees the game, the open chapter and locked chapters @smoke', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Bắt đầu' })).toBeVisible();
  await page
    .getByRole('button', { name: /Sắp ra mắt/ })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toContainText('chưa chơi được');
  expect(new URL(page.url()).pathname).toBe('/');
});

test('US-03 AC6, AC7: login leads to the wanted chapter; unknown chapters are explained', async ({
  page,
}) => {
  const email = await newPlayer(page);
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.waitForURL('/');
  await page.goto('/choi/1');
  await expect(page).toHaveURL(/dang-nhap\?next=%2Fchoi%2F1$/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('button', { name: 'Vào cảnh đầu tiên' })).toBeVisible();
  await page.goto('/choi/999999');
  await expect(page.getByText('Chương không khả dụng')).toBeVisible();
  await page.getByRole('button', { name: 'Về danh sách chương' }).click();
  await expect(page.getByRole('heading', { name: 'Các chương' })).toBeVisible();
});

test('US-06: after logging out, Back and private addresses show nothing', async ({ page }) => {
  await login(page, STAFF.admin);
  await page.goto('/quan-tri/nguoi-dung');
  await expect(page.getByRole('heading', { name: 'Người dùng' })).toBeVisible();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.waitForURL('/');
  await page.goBack();
  await expect(page).toHaveURL(/dang-nhap|\/$/);
  await expect(page.getByRole('heading', { name: 'Người dùng' })).toBeHidden();
  await page.goto('/quan-tri/nguoi-dung');
  await expect(page).toHaveURL(/dang-nhap/);
});

test('US-03 AC4, AC5: editors enter the admin area, players do not', async ({ page }) => {
  await page.goto('/quan-tri/chuong');
  await expect(page).toHaveURL(/dang-nhap/);
  await newPlayer(page);
  await page.goto('/quan-tri/chuong');
  await expect(page.getByText('Bạn không có quyền mở trang này')).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.waitForURL('/');
  await login(page, STAFF.editor);
  await page.getByRole('link', { name: 'Quản trị' }).click();
  await expect(page.getByRole('heading', { name: 'Chương', exact: true })).toBeVisible();
});
