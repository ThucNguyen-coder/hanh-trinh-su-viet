import { vi } from 'vitest';

export const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() };
export const path = { current: '/' };

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => path.current,
}));
