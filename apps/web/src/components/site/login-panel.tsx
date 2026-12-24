'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoginForm } from './login-form';
import { useSession } from './session';

export function LoginPanel({ next }: { next: string }) {
  const { setUser } = useSession();
  const router = useRouter();
  return (
    <div className="grid gap-4">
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
