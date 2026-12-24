'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from './session';
import { Button } from '@/components/ui/button';

const link = 'rounded-md px-3 py-2 font-medium hover:bg-white/15';

/** On every page except inside the 3D game, which has its own menu. */
export function Header() {
  const { user, logout } = useSession();
  const [failed, setFailed] = useState(false);
  return (
    <header className="bg-river text-white">
      <nav
        aria-label="Chính"
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2"
      >
        <Link href="/" className="mr-auto rounded-md py-2 pr-3 text-lg font-extrabold">
          Sử Việt Hành
        </Link>
        <Link href="/gioi-thieu" className={link}>
          Giới thiệu
        </Link>
        {user && user.role !== 'player' && (
          <Link href="/quan-tri/chuong" className={link}>
            Quản trị
          </Link>
        )}
        {user && (
          <>
            <Link href="/bo-suu-tap" className={link}>
              Kết cục đã mở
            </Link>
            <Link href="/ho-so" className={link}>
              {user.displayName}
            </Link>
            <button
              type="button"
              className={link}
              onClick={() => logout().catch(() => setFailed(true))}
            >
              Đăng xuất
            </button>
          </>
        )}
        {!user && (
          <>
            <Link href="/dang-nhap" className={link}>
              Đăng nhập
            </Link>
            <Button asChild variant="primary" size="small">
              <Link href="/dang-ky">Đăng ký</Link>
            </Button>
          </>
        )}
      </nav>
      {failed && (
        <p role="alert" className="bg-danger px-4 py-2 text-center">
          Chưa đăng xuất được. Kiểm tra mạng rồi bấm Đăng xuất lần nữa.
        </p>
      )}
    </header>
  );
}
