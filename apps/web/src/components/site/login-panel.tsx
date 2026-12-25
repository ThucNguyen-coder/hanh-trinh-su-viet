'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoginForm } from './login-form';
import { useSession } from './session';
import { Notice } from '@/components/ui/notice';

export function LoginPanel({ next, deleted }: { next: string; deleted?: boolean }) {
  const { setUser } = useSession();
  const router = useRouter();
  return (
    <div className="grid gap-4">
      {deleted && <Notice kind="success">Tài khoản và dữ liệu cá nhân của bạn đã được xóa.</Notice>}
      <LoginForm
        onLoggedIn={(user) => {
          setUser(user);
          router.replace(next);
        }}
      />
      <p>
        <Link href="/quen-mat-khau" className="font-semibold underline">
          Quên mật khẩu?
        </Link>
      </p>
      <p>
        Chưa có tài khoản?{' '}
        <Link href="/dang-ky" className="font-semibold underline">
          Đăng ký
        </Link>
      </p>
    </div>
  );
}
