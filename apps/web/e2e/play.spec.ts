import { expect, test } from '@playwright/test';
import {
  chapterStatus,
  choose,
  newPlayer,
  nextScene,
  optionOf,
  readToChoice,
  seed,
  startChapter,
  world,
  seededChapter,
} from './helpers';

test('US-02, 09, 14, 15, 16, 17, 18: sign up and play the whole chapter @smoke', async ({
  page,
}, info) => {
  test.setTimeout(400_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await newPlayer(page);
  await expect(chapterStatus(page)).toHaveText('Chưa chơi');
  await startChapter(page);

  for (let i = 0; i >= 0; i = nextScene(i)) {
    await readToChoice(page, i);
    await page.screenshot({ path: info.outputPath(`scene-${i + 1}.png`) });
    if (i === 0) {
      await choose(page, i, 'wrong');
      await expect(page.getByText('Lịch sử đã diễn ra thế nào')).toBeVisible();
      await page.getByText(/Xem nguồn tư liệu/).click();
      await expect(page.getByRole('link', { name: /wikisource/ }).first()).toHaveAttribute(
        'target',
        '_blank',
      );
      await page.screenshot({ path: info.outputPath('ending.png') });
      await page.getByRole('button', { name: 'Thử lại' }).click();
      for (const option of seed.scenes[i]!.options) {
        await expect(page.getByRole('button', { name: option.content })).toBeEnabled();
      }
    }
    await choose(page, i, 'right');
  }
  await expect(page.getByText('Số lần chọn sai: 1. Số lần thử lại: 1.')).toBeVisible();
  await page.screenshot({ path: info.outputPath('summary.png') });
  await page.getByRole('button', { name: 'Về danh sách chương' }).click();
  await expect(chapterStatus(page)).toHaveText('Hoàn thành');
  expect(errors).toEqual([]);
});

test('US-39: the browser never receives the answers before choosing', async ({ page }) => {
  await newPlayer(page);
  const bodies: string[] = [];
  page.on('response', async (response) => {
    if (response.url().includes('/api/v1/')) bodies.push(await response.text().catch(() => ''));
  });
  await startChapter(page);
  await readToChoice(page, 0);
  const received = bodies.join('\n');
  expect(received).toContain(optionOf(0, 'right'));
  expect(received).not.toMatch(/isCorrect|endingId|nextSceneId|consequence|explanation/);
});

test('US-12: walk, look around, pause, frame rate', async ({ page }) => {
  await newPlayer(page);
  await startChapter(page);
  await expect(page.locator('canvas')).toHaveAttribute('data-state', 'ready');
  const before = await world(page);

  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyW');
  const walked = await world(page);
  expect(Math.hypot(walked.x - before.x, walked.z - before.z)).toBeGreaterThan(1);

  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.width / 2, box.height / 3);
  await page.mouse.down();
  await page.mouse.move(box.width / 2 + 200, box.height / 3, { steps: 5 });
  await page.mouse.up();
  expect((await world(page)).cameraAngle).not.toBeCloseTo(walked.cameraAngle, 1);

  // AC3, AC4: the guide is open, so keys do not move anybody
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  const paused = await world(page);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  const after = await world(page);
  expect([after.x, after.z]).toEqual([paused.x, paused.z]);
  await page.getByRole('button', { name: 'Đã hiểu' }).click();

  await page.waitForTimeout(2000);
  const { fps } = await world(page);
  test.info().annotations.push({ type: 'fps', description: fps.toFixed(1) });
  console.log(`FPS on this computer: ${fps.toFixed(1)}`);
  expect(fps).toBeGreaterThan(30);
});

test('US-10, US-20: exit, closed tab and another device keep the save point', async ({
  page,
  browser,
}) => {
  await newPlayer(page);
  await startChapter(page);
  await readToChoice(page, 0);
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await page.getByRole('button', { name: 'Thoát về danh sách chương' }).click();
  await expect(chapterStatus(page)).toHaveText('Đang chơi');
  await seededChapter(page).getByRole('link', { name: 'Tiếp tục' }).click();
  await expect(page.getByRole('heading', { name: seed.scenes[0]!.question })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: seed.scenes[0]!.question })).toBeVisible();

  // the same account in another browser, after this tab was closed without warning
  const state = await page.context().storageState();
  await page.close();
  const other = await browser.newContext({ storageState: { cookies: state.cookies, origins: [] } });
  const tab = await other.newPage();
  await tab.goto('/');
  await tab.getByRole('link', { name: 'Tiếp tục' }).click();
  await tab.getByRole('button', { name: 'Đã hiểu' }).click(); // the guide, new on this device
  await expect(tab.getByRole('heading', { name: seed.scenes[0]!.question })).toBeVisible();
  await other.close();
});

test('US-12 AC2, US-40: a failing file shows a reload button, loaded files are reused', async ({
  page,
}) => {
  await newPlayer(page);
  const requests: string[] = [];
  let broken = true;
  await page.route('**/assets/**', (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return broken && route.request().url().includes('/models/canh-vat/thung-hang')
      ? route.abort()
      : route.continue();
  });
  await page.goto('/');
  await seededChapter(page).getByRole('link', { name: 'Bắt đầu' }).click();
  await expect(page.getByRole('heading', { name: 'Không tải được chương' })).toBeVisible();
  broken = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await page.getByRole('button', { name: 'Vào cảnh đầu tiên' }).click();
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  await readToChoice(page, 0);
  await choose(page, 0, 'wrong');
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await choose(page, 0, 'right');
  await expect(page.getByRole('heading', { name: seed.scenes[1]!.title })).toBeVisible();
  const loaded = requests.filter((path) => !path.includes('/models/canh-vat/thung-hang'));
  expect(loaded).toEqual([...new Set(loaded)]);
});

test('US-48: explains what to do when WebGL is off', async ({ page }) => {
  await newPlayer(page);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await seededChapter(page).getByRole('link', { name: 'Bắt đầu' }).click();
  await expect(page.getByText(/Tăng tốc phần cứng/)).toBeVisible();
});
