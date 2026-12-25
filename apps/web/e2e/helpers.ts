import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';

export const PASSWORD = process.env.E2E_PASSWORD as string;
export const STAFF = { editor: 'bientap@suviet.test', admin: 'quantri@suviet.test' };

interface SeedOption {
  content: string;
  ending?: string;
  /** Key of the next scene, or "end". */
  next?: string;
}
interface Seed {
  chapter: { title: string };
  scenes: {
    key: string;
    title: string;
    lines: unknown[];
    question: string;
    options: SeedOption[];
  }[];
  endings: { key: string; title: string }[] | Record<string, { title: string }>;
}
export const seed = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../api/db/seed/bach-dang-938.json'), 'utf8'),
) as Seed;
export const optionOf = (scene: number, kind: 'right' | 'wrong') =>
  seed.scenes[scene]!.options.find((o) => (kind === 'wrong') === (o.ending !== undefined))!.content;

/** Index of the scene after this one when the first right option is chosen; -1 at the end. */
export const nextScene = (scene: number) => {
  const { next } = seed.scenes[scene]!.options.find((o) => o.next)!;
  return seed.scenes.findIndex((s) => s.key === next);
};

/** The link in the newest email sent to this address. */
export async function mailLink(email: string, path: string): Promise<string> {
  const dir = process.env.E2E_OUTBOX as string;
  let link: string | undefined;
  await expect
    .poll(() => {
      const mails = existsSync(dir) ? readdirSync(dir).sort().reverse() : [];
      for (const file of mails) {
        const mail = JSON.parse(readFileSync(join(dir, file), 'utf8')) as {
          to: string;
          text: string;
        };
        if (mail.to === email && mail.text.includes(path)) {
          link = /https?:\/\/\S+/.exec(mail.text)?.[0];
          return link;
        }
      }
      return undefined;
    })
    .toBeTruthy();
  return link as string;
}

export async function login(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/dang-nhap');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeVisible();
}

/** Signs up through the screens, opens the emailed link and logs in. */
export async function newPlayer(page: Page): Promise<string> {
  const email = `${randomUUID()}@example.com`;
  await page.goto('/dang-ky');
  await page.getByLabel('Tên hiển thị').fill('Người chơi thử');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Nhập lại mật khẩu').fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Đăng ký' }).click();
  await expect(page.getByText('Đã tạo tài khoản.')).toBeVisible();
  await page.goto(await mailLink(email, '/xac-thuc'));
  await page.getByRole('button', { name: 'Xác thực email' }).click();
  await expect(page.getByText('Email đã được xác thực.')).toBeVisible();
  await login(page, email);
  return email;
}

export async function startChapter(page: Page): Promise<void> {
  await page.goto('/');
  await seededChapter(page).getByRole('link', { name: 'Bắt đầu' }).click();
  await page.getByRole('button', { name: 'Vào cảnh đầu tiên' }).click();
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
}

export async function readToChoice(page: Page, scene: number): Promise<void> {
  const { title, lines, question } = seed.scenes[scene]!;
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  for (let i = 1; i <= lines.length; i += 1) {
    await expect(page.getByText(`${i}/${lines.length}`)).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: question })).toBeVisible();
}

export async function choose(page: Page, scene: number, kind: 'right' | 'wrong'): Promise<void> {
  await page.waitForTimeout(450); // the panel ignores clicks right after it appears
  await page.getByRole('button', { name: optionOf(scene, kind) }).click();
}

export const world = (page: Page) =>
  page.evaluate(() => {
    const w = window.__svhWorld!;
    return { ...w.state, fps: w.fps };
  });

export async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await expect(page.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
  await page.waitForLoadState();
}

/** Error boxes of the app; Next.js keeps an own empty role="alert" on every page. */
export const alerts = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

/** Card of the seeded chapter; tests running next to this one may publish others. */
export const seededChapter = (page: Page) =>
  page.getByRole('listitem').filter({ hasText: seed.chapter.title });
export const chapterStatus = (page: Page) => seededChapter(page).getByTestId('chapter-status');
