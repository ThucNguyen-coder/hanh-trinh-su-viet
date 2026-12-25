'use client';

import type { Role, SessionUser } from '@su-viet/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { api, toApiError } from '@/lib/api';

interface Session {
  /** undefined = still asking the server, null = guest */
  user: SessionUser | null | undefined;
  /** The server could not say who the user is. */
  failed: boolean;
  setUser: (user: SessionUser) => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession needs SessionProvider');
  return session;
}

/** A full page load instead of an in-app one, so nothing private stays in memory. */
export const leaveTo = (path: string) => window.location.replace(path);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>();
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setUser(await api.get<SessionUser>('/me'));
      setFailed(false);
    } catch (reason) {
      const error = toApiError(reason);
      if (error.status === 401) setUser(null);
      setFailed(error.status !== 401);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // The Back button can restore a frozen copy of a page seen before logging out (US-06).
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch (reason) {
      if (toApiError(reason).status !== 401) throw reason;
    }
    leaveTo('/');
  }, []);

  const value = useMemo(
    () => ({ user, failed, setUser, refresh, logout }),
    [user, failed, refresh, logout],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Shows its children only to signed-in users (with one of `roles`). The API checks again. */
export function RequireUser({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, failed, refresh } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (user === null) router.replace(`/dang-nhap?next=${encodeURIComponent(pathname)}`);
  }, [user, router, pathname]);

  if (failed && !user) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <Notice
          kind="error"
          action={
            <Button size="small" onClick={() => void refresh()}>
              Thử lại
            </Button>
          }
        >
          Không kiểm tra được phiên đăng nhập. Kiểm tra mạng rồi thử lại.
        </Notice>
      </main>
    );
  }
  if (!user) return <p className="p-6">Đang kiểm tra đăng nhập…</p>;
  if (roles && !roles.includes(user.role)) {
    return (
      <main className="mx-auto grid max-w-2xl gap-4 p-6">
        <h1 className="text-2xl font-bold">Bạn không có quyền mở trang này</h1>
        <p>Trang quản trị dành cho biên tập viên và quản trị viên.</p>
        <Button asChild className="justify-self-start">
          <Link href="/">Về danh sách chương</Link>
        </Button>
      </main>
    );
  }
  return children;
}
