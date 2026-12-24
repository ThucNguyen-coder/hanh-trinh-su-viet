import type { Metadata } from 'next';
import { AccountPage } from '@/components/site/form';
import { LoginPanel } from '@/components/site/login-panel';
import { safeNext } from '@/lib/utils';

export const metadata: Metadata = { title: 'Đăng nhập' };

export default async function LoginPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next, 'da-xoa': deleted } = await props.searchParams;
  return (
    <AccountPage title="Đăng nhập">
      <LoginPanel
        next={safeNext(typeof next === 'string' ? next : null)}
        deleted={deleted !== undefined}
      />
    </AccountPage>
  );
}
